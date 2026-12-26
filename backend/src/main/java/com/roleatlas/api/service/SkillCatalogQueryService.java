package com.roleatlas.api.service;

import com.roleatlas.api.dto.SkillCatalogItemDto;
import com.roleatlas.api.dto.SkillCatalogResponse;
import com.roleatlas.common.SkillItemType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@Transactional(readOnly = true)
public class SkillCatalogQueryService {

    private final JdbcClient jdbcClient;

    public SkillCatalogQueryService(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    public SkillCatalogResponse getCatalog() {
        String skillsSql = """
                SELECT id, canonical_name, item_type
                FROM skills
                ORDER BY
                    CASE item_type WHEN 'TECH_STACK' THEN 0 ELSE 1 END,
                    LOWER(canonical_name) ASC,
                    id ASC
                """;
        List<SkillRow> skillRows = jdbcClient.sql(skillsSql)
                .query((rs, rowNum) -> new SkillRow(
                        rs.getLong("id"),
                        rs.getString("canonical_name"),
                        SkillItemType.valueOf(rs.getString("item_type"))
                ))
                .list();

        String aliasesSql = """
                SELECT skill_id, alias_normalized
                FROM skill_aliases
                ORDER BY skill_id ASC, alias_normalized ASC
                """;
        Map<Long, List<String>> aliasesBySkillId = new LinkedHashMap<>();
        jdbcClient.sql(aliasesSql)
                .query((rs, rowNum) -> new AliasRow(
                        rs.getLong("skill_id"),
                        rs.getString("alias_normalized")
                ))
                .list()
                .forEach(row -> aliasesBySkillId
                        .computeIfAbsent(row.skillId(), k -> new ArrayList<>())
                        .add(row.alias()));

        List<SkillCatalogItemDto> items = new ArrayList<>(skillRows.size());
        for (SkillRow skill : skillRows) {
            List<String> aliases = aliasesBySkillId.getOrDefault(skill.id(), List.of());
            items.add(new SkillCatalogItemDto(
                    skill.id(),
                    skill.canonicalName(),
                    skill.itemType(),
                    List.copyOf(aliases)
            ));
        }
        return new SkillCatalogResponse(items);
    }

    private record SkillRow(long id, String canonicalName, SkillItemType itemType) {
    }

    private record AliasRow(long skillId, String alias) {
    }
}
