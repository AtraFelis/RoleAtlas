import { useQuery } from '@tanstack/react-query';
import {
  ApiClientError,
  fetchEvidence,
  fetchFeatures,
  fetchRoleComparison,
  fetchRoleDemand,
  fetchRoles,
  fetchSkillAssociations,
  fetchSkillCatalog,
} from './client';
import type {
  EvidenceResponse,
  FeaturesResponse,
  RequirementTypeFilter,
  RoleComparisonResponse,
  RoleDemandResponse,
  RolesResponse,
  SeniorityFilter,
  SkillAssociationsResponse,
  SkillCatalogResponse,
} from './types';

export const FIVE_MINUTES_MS = 5 * 60 * 1000;
export const THIRTY_MINUTES_MS = 30 * 60 * 1000;

export function shouldRetryQuery(failureCount: number, error: Error): boolean {
  if (
    error instanceof ApiClientError &&
    error.status >= 400 &&
    error.status < 500
  ) {
    return false;
  }
  return failureCount < 1;
}

export function useFeaturesQuery() {
  return useQuery<FeaturesResponse, Error>({
    queryKey: ['features'],
    queryFn: ({ signal }) => fetchFeatures(signal),
    staleTime: FIVE_MINUTES_MS,
    retry: shouldRetryQuery,
  });
}

export function useSkillCatalogQuery() {
  return useQuery<SkillCatalogResponse, Error>({
    queryKey: ['skillCatalog'],
    queryFn: ({ signal }) => fetchSkillCatalog(signal),
    staleTime: THIRTY_MINUTES_MS,
    retry: shouldRetryQuery,
  });
}

export function useRolesQuery() {
  return useQuery<RolesResponse, Error>({
    queryKey: ['roles'],
    queryFn: ({ signal }) => fetchRoles(signal),
    staleTime: FIVE_MINUTES_MS,
    retry: shouldRetryQuery,
  });
}

export function useRoleDemandQuery(
  roleCode: string | null,
  requirementType: RequirementTypeFilter,
  seniority: SeniorityFilter = 'ALL',
) {
  return useQuery<RoleDemandResponse, Error>({
    queryKey: ['roleDemand', roleCode, requirementType, seniority],
    queryFn: ({ signal }) =>
      fetchRoleDemand(roleCode as string, requirementType, seniority, signal),
    enabled: Boolean(roleCode),
    staleTime: FIVE_MINUTES_MS,
    retry: shouldRetryQuery,
  });
}

export interface UseEvidenceQueryOptions {
  roleCode: string | null;
  skillId: number | null;
  requirementType: RequirementTypeFilter;
  seniority?: SeniorityFilter;
  coSkillId?: number | null;
  companyName?: string | null;
  periodBucket?: string | null;
  page: number;
  size?: number;
}

export function useEvidenceQuery({
  roleCode,
  skillId,
  requirementType,
  seniority = 'ALL',
  coSkillId = null,
  companyName = null,
  periodBucket = null,
  page,
  size = 20,
}: UseEvidenceQueryOptions) {
  return useQuery<EvidenceResponse, Error>({
    queryKey: [
      'evidence',
      roleCode,
      skillId,
      requirementType,
      seniority,
      coSkillId,
      companyName,
      periodBucket,
      page,
      size,
    ],
    queryFn: ({ signal }) =>
      fetchEvidence(
        {
          roleCode: roleCode as string,
          skillId: skillId as number,
          requirementType,
          seniority,
          coSkillId,
          companyName,
          periodBucket,
          page,
          size,
        },
        signal,
      ),
    enabled: Boolean(roleCode) && skillId !== null,
    staleTime: FIVE_MINUTES_MS,
    placeholderData: (previousData, previousQuery) => {
      if (!previousData || !previousQuery) return undefined;
      const prevKey = previousQuery.queryKey;
      const sameScope =
        prevKey[1] === roleCode &&
        prevKey[2] === skillId &&
        prevKey[3] === requirementType &&
        prevKey[4] === seniority &&
        prevKey[5] === coSkillId &&
        prevKey[6] === companyName &&
        prevKey[7] === periodBucket;
      return sameScope ? previousData : undefined;
    },
    retry: shouldRetryQuery,
  });
}

export function useSkillAssociationsQuery(
  roleCode: string | null,
  skillId: number | null,
  seniority: SeniorityFilter = 'ALL',
  limit = 5,
) {
  return useQuery<SkillAssociationsResponse, Error>({
    queryKey: ['skillAssociations', roleCode, skillId, seniority, limit],
    queryFn: ({ signal }) =>
      fetchSkillAssociations(
        roleCode as string,
        skillId as number,
        seniority,
        limit,
        signal,
      ),
    enabled: Boolean(roleCode) && skillId !== null,
    staleTime: FIVE_MINUTES_MS,
    retry: shouldRetryQuery,
  });
}

export function useRoleComparisonQuery(
  roleCodes: string[],
  requirementType: RequirementTypeFilter = 'ALL',
  seniority: SeniorityFilter = 'ALL',
) {
  const key = roleCodes.join(',');
  return useQuery<RoleComparisonResponse, Error>({
    queryKey: ['roleComparison', key, requirementType, seniority],
    queryFn: ({ signal }) =>
      fetchRoleComparison(roleCodes, requirementType, seniority, signal),
    enabled: roleCodes.length >= 2 && roleCodes.length <= 3,
    staleTime: FIVE_MINUTES_MS,
    retry: shouldRetryQuery,
  });
}
