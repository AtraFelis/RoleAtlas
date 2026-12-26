import { useQuery } from '@tanstack/react-query';
import { requestJson } from './client';
import { FIVE_MINUTES_MS, shouldRetryQuery } from './queries';
import type { RequirementTypeFilter, SkillItemType } from './types';

export type TrendGranularity = 'MONTH' | 'QUARTER';

export interface TrendBucketDto {
  bucketKey: string;
  totalPostings: number;
  lowSample: boolean;
}

export interface TrendPointDto {
  bucketKey: string;
  postingCount: number;
  percentage: number | null;
  deltaPctPoints: number | null;
}

export interface TrendSeriesDto {
  skillId: number;
  canonicalName: string;
  itemType: SkillItemType;
  points: TrendPointDto[];
}

export interface DemandTrendsResponse {
  roleCode: string;
  roleName: string;
  granularity: TrendGranularity;
  requirementType: RequirementTypeFilter;
  windowMonths: number;
  validBucketCount: number;
  sufficientData: boolean;
  buckets: TrendBucketDto[];
  series: TrendSeriesDto[];
}

export interface CompanyRoleCountDto {
  roleCode: string;
  roleName: string;
  postingCount: number;
}

export interface CompanySummaryDto {
  companyName: string;
  totalPostings: number;
  roleCounts: CompanyRoleCountDto[];
  firstSeenMonth: string | null;
  lastSeenMonth: string | null;
}

export interface CompanyListResponse {
  windowMonths: number;
  windowStart: string;
  windowEnd: string;
  companies: CompanySummaryDto[];
}

export type RepeatBasis = 'MULTI_MONTH' | 'MULTI_POSTING' | 'NONE';

export interface CompanySkillItemDto {
  skillId: number;
  canonicalName: string;
  postingCount: number;
  percentage: number;
  requiredCount: number;
  preferredCount: number;
  repeatBasis: RepeatBasis;
  activeMonths: string[];
}

export interface CompanyAnalysisResponse {
  companyName: string;
  roleCode: string;
  roleName: string;
  requirementType: RequirementTypeFilter;
  windowMonths: number;
  windowStart: string;
  windowEnd: string;
  totalPostings: number;
  distinctMonths: number;
  lowSampleWarning: boolean;
  availableRoles: CompanyRoleCountDto[];
  techStacks: CompanySkillItemDto[];
  competencies: CompanySkillItemDto[];
}

export function fetchDemandTrends(
  roleCode: string,
  granularity: TrendGranularity,
  requirementType: RequirementTypeFilter,
  skillIds: number[],
  signal?: AbortSignal,
): Promise<DemandTrendsResponse> {
  const params = new URLSearchParams({
    granularity,
    requirementType,
  });
  if (skillIds.length > 0) {
    params.set('skillIds', skillIds.join(','));
  }
  return requestJson<DemandTrendsResponse>(
    `/api/v1/roles/${encodeURIComponent(roleCode)}/trends?${params.toString()}`,
    signal,
  );
}

export function fetchCompanies(
  signal?: AbortSignal,
): Promise<CompanyListResponse> {
  return requestJson<CompanyListResponse>('/api/v1/companies', signal);
}

export function fetchCompanyAnalysis(
  companyName: string,
  roleCode: string | null,
  requirementType: RequirementTypeFilter,
  signal?: AbortSignal,
): Promise<CompanyAnalysisResponse> {
  const params = new URLSearchParams({
    companyName,
    requirementType,
  });
  if (roleCode && roleCode !== 'ALL') {
    params.set('roleCode', roleCode);
  }
  return requestJson<CompanyAnalysisResponse>(
    `/api/v1/companies/analysis?${params.toString()}`,
    signal,
  );
}

export function useDemandTrendsQuery(
  roleCode: string | null,
  granularity: TrendGranularity,
  requirementType: RequirementTypeFilter,
  skillIds: number[],
) {
  const skillKey = skillIds.join(',');
  return useQuery<DemandTrendsResponse, Error>({
    queryKey: ['demandTrends', roleCode, granularity, requirementType, skillKey],
    queryFn: ({ signal }) =>
      fetchDemandTrends(
        roleCode as string,
        granularity,
        requirementType,
        skillIds,
        signal,
      ),
    enabled: Boolean(roleCode),
    staleTime: FIVE_MINUTES_MS,
    retry: shouldRetryQuery,
  });
}

export function useCompaniesQuery() {
  return useQuery<CompanyListResponse, Error>({
    queryKey: ['companies'],
    queryFn: ({ signal }) => fetchCompanies(signal),
    staleTime: FIVE_MINUTES_MS,
    retry: shouldRetryQuery,
  });
}

export function useCompanyAnalysisQuery(
  companyName: string | null,
  roleCode: string | null,
  requirementType: RequirementTypeFilter,
) {
  const effectiveRole = roleCode && roleCode !== 'ALL' ? roleCode : 'ALL';
  return useQuery<CompanyAnalysisResponse, Error>({
    queryKey: ['companyAnalysis', companyName, effectiveRole, requirementType],
    queryFn: ({ signal }) =>
      fetchCompanyAnalysis(
        companyName as string,
        effectiveRole,
        requirementType,
        signal,
      ),
    enabled: Boolean(companyName),
    staleTime: FIVE_MINUTES_MS,
    retry: shouldRetryQuery,
  });
}
