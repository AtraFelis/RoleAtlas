import { useQuery } from '@tanstack/react-query';
import { requestJson } from './client';
import { FIVE_MINUTES_MS, shouldRetryQuery } from './queries';
import type { RequirementTypeFilter, SkillItemType } from './types';

export type ExperienceGapTag =
  | 'EXPERIENCED_KEY'
  | 'COMMON_CORE'
  | 'ENTRY_HIGHER'
  | 'NEUTRAL';

export interface ExperienceGapRuleSummaryDto {
  entryCommonHighlights: string[];
  experiencedKeyHighlights: string[];
  summaryText: string;
}

export interface ExperienceGapItemDto {
  skillId: number;
  canonicalName: string;
  itemType: SkillItemType;
  entryJuniorCount: number;
  entryJuniorPct: number;
  experiencedCount: number;
  experiencedPct: number;
  gapPctPoints: number;
  gapTag: ExperienceGapTag;
}

export interface ExperienceGapResponse {
  roleCode: string;
  roleName: string;
  requirementType: RequirementTypeFilter;
  entryJuniorPostings: number;
  experiencedPostings: number;
  unspecifiedExcludedCount: number;
  minPerGroup: number;
  sufficientSample: boolean;
  ruleSummary: ExperienceGapRuleSummaryDto;
  items: ExperienceGapItemDto[];
}

export function fetchExperienceGap(
  roleCode: string,
  requirementType: RequirementTypeFilter,
  signal?: AbortSignal,
): Promise<ExperienceGapResponse> {
  const params = new URLSearchParams({ requirementType });
  return requestJson<ExperienceGapResponse>(
    `/api/v1/roles/${encodeURIComponent(roleCode)}/experience-gap?${params.toString()}`,
    signal,
  );
}

export function useExperienceGapQuery(
  roleCode: string | null,
  requirementType: RequirementTypeFilter,
) {
  return useQuery<ExperienceGapResponse, Error>({
    queryKey: ['experienceGap', roleCode, requirementType],
    queryFn: ({ signal }) =>
      fetchExperienceGap(roleCode as string, requirementType, signal),
    enabled: Boolean(roleCode),
    staleTime: FIVE_MINUTES_MS,
    retry: shouldRetryQuery,
  });
}
