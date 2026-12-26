import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { requestJson } from './client';
import { FIVE_MINUTES_MS, shouldRetryQuery } from './queries';
import type { SeniorityFilter, SkillItemType } from './types';

export interface PersonalGapRequest {
  targetRoleCode: string;
  ownedSkillIds: number[];
  seniority?: SeniorityFilter;
}

export interface PersonalGapItemDto {
  skillId: number;
  canonicalName: string;
  itemType: SkillItemType;
  postingCount: number;
  percentage: number | null;
  requiredCount: number;
  requiredPct: number | null;
  preferredCount: number;
  preferredPct: number | null;
}

export interface CoOccurringSkillDto {
  skillId: number;
  canonicalName: string;
}

export type RecommendationTipSource = 'CURATED' | 'RULE_FALLBACK';

export interface PersonalGapRecommendationDto {
  rank: number;
  skillId: number;
  canonicalName: string;
  itemType: SkillItemType;
  stageLabel: string;
  appearancePct: number | null;
  requiredPct: number | null;
  preferredPct: number | null;
  postingCount: number;
  actionTip: string;
  tipSource: RecommendationTipSource;
  coOccurringSkills: CoOccurringSkillDto[];
}

export interface CrossRoleMatchDto {
  roleCode: string;
  roleName: string;
  totalPostings: number;
  matchedCount: number;
  totalRequiredItems: number;
  weightedMatchPct: number | null;
}

export interface PersonalGapResponse {
  targetRoleCode: string;
  targetRoleName: string;
  appliedSeniority: SeniorityFilter;
  totalPostings: number;
  excludedUnspecifiedCount: number;
  lowSampleWarning: boolean;
  matchedTechStacks: PersonalGapItemDto[];
  missingTechStacks: PersonalGapItemDto[];
  matchedCompetencies: PersonalGapItemDto[];
  missingCompetencies: PersonalGapItemDto[];
  topRecommendations: PersonalGapRecommendationDto[];
  crossRoleMatches: CrossRoleMatchDto[];
}

export function analyzePersonalGap(
  request: PersonalGapRequest,
  signal?: AbortSignal,
): Promise<PersonalGapResponse> {
  return requestJson<PersonalGapResponse>(
    '/api/v1/personal-gap/analyze',
    signal,
    {
      method: 'POST',
      body: JSON.stringify(request),
    },
  );
}

export function usePersonalGapAnalysisQuery(
  targetRoleCode: string | null,
  ownedSkillIds: number[],
  seniority: SeniorityFilter = 'ALL',
) {
  const sortedOwnedIds = useMemo(
    () =>
      Array.from(
        new Set(
          ownedSkillIds.filter(
            (id) => Number.isSafeInteger(id) && id > 0,
          ),
        ),
      ).sort((a, b) => a - b),
    [ownedSkillIds],
  );

  const ownedKey = sortedOwnedIds.join(',');

  return useQuery<PersonalGapResponse, Error>({
    queryKey: ['personalGap', targetRoleCode, ownedKey, seniority],
    queryFn: ({ signal }) =>
      analyzePersonalGap(
        {
          targetRoleCode: targetRoleCode as string,
          ownedSkillIds: sortedOwnedIds,
          seniority,
        },
        signal,
      ),
    enabled: Boolean(targetRoleCode),
    staleTime: FIVE_MINUTES_MS,
    placeholderData: (previousData) =>
      previousData && previousData.targetRoleCode === targetRoleCode
        ? previousData
        : undefined,
    retry: shouldRetryQuery,
  });
}
