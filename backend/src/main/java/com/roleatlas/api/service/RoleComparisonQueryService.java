package com.roleatlas.api.service;

import com.roleatlas.api.config.FeatureGateProperties;
import com.roleatlas.api.dto.DemandItemDto;
import com.roleatlas.api.dto.RequirementTypeFilter;
import com.roleatlas.api.dto.RoleComparisonResponse;
import com.roleatlas.api.dto.RoleComparisonResponse.ComparedRoleHeaderDto;
import com.roleatlas.api.dto.RoleComparisonResponse.ComparedSkillItemDto;
import com.roleatlas.api.dto.RoleComparisonResponse.RoleMetricDto;
import com.roleatlas.api.dto.RoleDemandResponse;
import com.roleatlas.api.dto.SeniorityFilter;
import com.roleatlas.api.exception.InvalidRequestException;
import com.roleatlas.common.RoleCategoryCode;
import com.roleatlas.common.SkillItemType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@Transactional(readOnly = true)
public class RoleComparisonQueryService {

    private static final int MIN_ROLES = 2;
    private static final int MAX_ROLES = 3;
    private static final long SKEW_MULTIPLIER = 3L;

    private final RoleDashboardQueryService dashboardQueryService;
    private final FeatureGateProperties featureGateProperties;

    public RoleComparisonQueryService(
            RoleDashboardQueryService dashboardQueryService,
            FeatureGateProperties featureGateProperties
    ) {
        this.dashboardQueryService = dashboardQueryService;
        this.featureGateProperties = featureGateProperties;
    }

    public RoleComparisonResponse compareRoles(
            String rawRoleCodes,
            RequirementTypeFilter requirementType,
            SeniorityFilter seniority
    ) {
        List<RoleCategoryCode> roleCodes = parseRoleCodes(rawRoleCodes);
        RequirementTypeFilter effectiveReqType = requirementType != null ? requirementType : RequirementTypeFilter.ALL;
        SeniorityFilter effectiveSeniority = seniority != null ? seniority : SeniorityFilter.ALL;

        List<RoleDemandResponse> demands = new ArrayList<>(roleCodes.size());
        List<ComparedRoleHeaderDto> headers = new ArrayList<>(roleCodes.size());
        int minPostings = Integer.MAX_VALUE;
        int maxPostings = 0;

        for (RoleCategoryCode roleCode : roleCodes) {
            RoleDemandResponse demand = dashboardQueryService.getRoleDemand(
                    roleCode.name(),
                    effectiveReqType,
                    effectiveSeniority
            );
            demands.add(demand);
            headers.add(new ComparedRoleHeaderDto(
                    demand.roleCode(),
                    demand.roleName(),
                    demand.totalPostings(),
                    demand.excludedUnspecifiedCount(),
                    demand.lowSampleWarning()
            ));
            minPostings = Math.min(minPostings, demand.totalPostings());
            maxPostings = Math.max(maxPostings, demand.totalPostings());
        }

        boolean sampleSkewWarning = minPostings < featureGateProperties.lowSampleThreshold()
                || (minPostings > 0 && maxPostings >= minPostings * SKEW_MULTIPLIER);

        SplitResult techResult = buildComparisonBuckets(demands, SkillItemType.TECH_STACK);
        SplitResult compResult = buildComparisonBuckets(demands, SkillItemType.COMPETENCY);

        return new RoleComparisonResponse(
                effectiveReqType,
                effectiveSeniority,
                headers,
                sampleSkewWarning,
                techResult.common(),
                techResult.distinct(),
                compResult.common(),
                compResult.distinct()
        );
    }

    private SplitResult buildComparisonBuckets(List<RoleDemandResponse> demands, SkillItemType itemType) {
        Map<Long, String> skillNames = new LinkedHashMap<>();
        List<Map<Long, DemandItemDto>> itemsByRole = new ArrayList<>(demands.size());

        for (RoleDemandResponse demand : demands) {
            List<DemandItemDto> sourceList = itemType == SkillItemType.TECH_STACK
                    ? demand.techStacks()
                    : demand.competencies();
            Map<Long, DemandItemDto> roleMap = new LinkedHashMap<>();
            for (DemandItemDto item : sourceList) {
                roleMap.put(item.skillId(), item);
                skillNames.putIfAbsent(item.skillId(), item.canonicalName());
            }
            itemsByRole.add(roleMap);
        }

        List<ComparedSkillItemDto> common = new ArrayList<>();
        List<ComparedSkillItemDto> distinct = new ArrayList<>();

        for (Map.Entry<Long, String> entry : skillNames.entrySet()) {
            long skillId = entry.getKey();
            String canonicalName = entry.getValue();
            int presentRoleCount = 0;
            List<RoleMetricDto> metrics = new ArrayList<>(demands.size());

            for (int i = 0; i < demands.size(); i++) {
                RoleDemandResponse demand = demands.get(i);
                DemandItemDto item = itemsByRole.get(i).get(skillId);
                if (item != null && item.postingCount() > 0) {
                    presentRoleCount++;
                    metrics.add(new RoleMetricDto(
                            demand.roleCode(),
                            item.postingCount(),
                            item.percentage(),
                            item.requiredCount(),
                            item.preferredCount()
                    ));
                } else {
                    BigDecimal zeroPct = demand.totalPostings() > 0
                            ? BigDecimal.ZERO.setScale(2)
                            : null;
                    metrics.add(new RoleMetricDto(
                            demand.roleCode(),
                            0,
                            zeroPct,
                            0,
                            0
                    ));
                }
            }

            ComparedSkillItemDto row = new ComparedSkillItemDto(
                    skillId,
                    canonicalName,
                    itemType,
                    presentRoleCount,
                    metrics
            );
            if (presentRoleCount == demands.size()) {
                common.add(row);
            } else if (presentRoleCount > 0) {
                distinct.add(row);
            }
        }

        common.sort(Comparator.comparing(RoleComparisonQueryService::sumPct).reversed()
                .thenComparing(Comparator.comparingInt(RoleComparisonQueryService::sumCount).reversed())
                .thenComparing(ComparedSkillItemDto::canonicalName, String.CASE_INSENSITIVE_ORDER)
                .thenComparingLong(ComparedSkillItemDto::skillId));

        distinct.sort(Comparator.comparing(RoleComparisonQueryService::maxPct).reversed()
                .thenComparing(Comparator.comparingInt(RoleComparisonQueryService::sumCount).reversed())
                .thenComparing(ComparedSkillItemDto::canonicalName, String.CASE_INSENSITIVE_ORDER)
                .thenComparingLong(ComparedSkillItemDto::skillId));

        return new SplitResult(common, distinct);
    }

    private static BigDecimal sumPct(ComparedSkillItemDto item) {
        BigDecimal total = BigDecimal.ZERO;
        for (RoleMetricDto metric : item.roleMetrics()) {
            if (metric.percentage() != null) {
                total = total.add(metric.percentage());
            }
        }
        return total;
    }

    private static BigDecimal maxPct(ComparedSkillItemDto item) {
        BigDecimal max = BigDecimal.ZERO;
        for (RoleMetricDto metric : item.roleMetrics()) {
            if (metric.percentage() != null && metric.percentage().compareTo(max) > 0) {
                max = metric.percentage();
            }
        }
        return max;
    }

    private static int sumCount(ComparedSkillItemDto item) {
        int sum = 0;
        for (RoleMetricDto metric : item.roleMetrics()) {
            sum += metric.postingCount();
        }
        return sum;
    }

    private List<RoleCategoryCode> parseRoleCodes(String rawRoleCodes) {
        if (rawRoleCodes == null || rawRoleCodes.isBlank()) {
            throw new InvalidRequestException("roleCodes is required and must contain 2 to 3 distinct role codes.");
        }
        String[] tokens = rawRoleCodes.split(",");
        if (tokens.length < MIN_ROLES || tokens.length > MAX_ROLES) {
            throw new InvalidRequestException("roleCodes must contain between 2 and 3 distinct role codes.");
        }
        Set<RoleCategoryCode> seen = new LinkedHashSet<>();
        for (String token : tokens) {
            String trimmed = token.trim();
            if (trimmed.isEmpty()) {
                throw new InvalidRequestException("roleCodes must not contain empty values.");
            }
            RoleCategoryCode code = RoleDashboardQueryService.parseRoleCode(trimmed);
            if (!seen.add(code)) {
                throw new InvalidRequestException("Duplicate role code in roleCodes: " + code.name());
            }
        }
        if (seen.size() < MIN_ROLES || seen.size() > MAX_ROLES) {
            throw new InvalidRequestException("roleCodes must contain between 2 and 3 distinct role codes.");
        }
        return new ArrayList<>(seen);
    }

    private record SplitResult(List<ComparedSkillItemDto> common, List<ComparedSkillItemDto> distinct) {
    }
}
