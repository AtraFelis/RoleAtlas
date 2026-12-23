import { useQuery } from '@tanstack/react-query';
import {
  ApiClientError,
  fetchEvidence,
  fetchRoleDemand,
  fetchRoles,
} from './client';
import type {
  EvidenceResponse,
  RequirementTypeFilter,
  RoleDemandResponse,
  RolesResponse,
} from './types';

export const FIVE_MINUTES_MS = 5 * 60 * 1000;

function shouldRetry(failureCount: number, error: Error): boolean {
  if (
    error instanceof ApiClientError &&
    error.status >= 400 &&
    error.status < 500
  ) {
    return false;
  }
  return failureCount < 1;
}

export function useRolesQuery() {
  return useQuery<RolesResponse, Error>({
    queryKey: ['roles'],
    queryFn: ({ signal }) => fetchRoles(signal),
    staleTime: FIVE_MINUTES_MS,
    retry: shouldRetry,
  });
}

export function useRoleDemandQuery(
  roleCode: string | null,
  requirementType: RequirementTypeFilter,
) {
  return useQuery<RoleDemandResponse, Error>({
    queryKey: ['roleDemand', roleCode, requirementType],
    queryFn: ({ signal }) =>
      fetchRoleDemand(roleCode as string, requirementType, signal),
    enabled: Boolean(roleCode),
    staleTime: FIVE_MINUTES_MS,
    retry: shouldRetry,
  });
}

export interface UseEvidenceQueryOptions {
  roleCode: string | null;
  skillId: number | null;
  requirementType: RequirementTypeFilter;
  page: number;
  size?: number;
}

export function useEvidenceQuery({
  roleCode,
  skillId,
  requirementType,
  page,
  size = 20,
}: UseEvidenceQueryOptions) {
  return useQuery<EvidenceResponse, Error>({
    queryKey: ['evidence', roleCode, skillId, requirementType, page, size],
    queryFn: ({ signal }) =>
      fetchEvidence(
        {
          roleCode: roleCode as string,
          skillId: skillId as number,
          requirementType,
          page,
          size,
        },
        signal,
      ),
    enabled: Boolean(roleCode) && skillId !== null,
    staleTime: FIVE_MINUTES_MS,
    placeholderData: (previousData) =>
      previousData &&
      previousData.roleCode === roleCode &&
      previousData.skillId === skillId &&
      previousData.requirementType === requirementType
        ? previousData
        : undefined,
    retry: shouldRetry,
  });
}
