import type {
  ApiErrorResponse,
  EvidenceResponse,
  FeaturesResponse,
  HealthResponse,
  RequirementTypeFilter,
  RoleComparisonResponse,
  RoleDemandResponse,
  RolesResponse,
  SeniorityFilter,
  SkillAssociationsResponse,
  SkillCatalogResponse,
} from './types';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly apiMessage: string;

  constructor(status: number, code: string, apiMessage: string) {
    super(apiMessage);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.apiMessage = apiMessage;
  }
}

export async function requestJson<T>(
  url: string,
  signal?: AbortSignal,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(url, {
    method: init?.method ?? 'GET',
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
    body: init?.body,
    signal,
  });

  if (!response.ok) {
    let code = `HTTP_${response.status}`;
    let message = '요청을 처리하는 중 오류가 발생했습니다.';
    try {
      const payload = (await response.json()) as Partial<ApiErrorResponse>;
      if (typeof payload.code === 'string' && payload.code) {
        code = payload.code;
      }
      if (typeof payload.message === 'string' && payload.message) {
        message = payload.message;
      }
    } catch {
      // Fall back to default message when response body is not JSON.
    }
    throw new ApiClientError(response.status, code, message);
  }

  return (await response.json()) as T;
}

export function fetchFeatures(signal?: AbortSignal): Promise<FeaturesResponse> {
  return requestJson<FeaturesResponse>('/api/v1/features', signal);
}

export function fetchSkillCatalog(
  signal?: AbortSignal,
): Promise<SkillCatalogResponse> {
  return requestJson<SkillCatalogResponse>('/api/v1/skills/catalog', signal);
}

export function fetchRoles(signal?: AbortSignal): Promise<RolesResponse> {
  return requestJson<RolesResponse>('/api/v1/roles', signal);
}

export function fetchRoleDemand(
  roleCode: string,
  requirementType: RequirementTypeFilter,
  seniority: SeniorityFilter = 'ALL',
  signal?: AbortSignal,
): Promise<RoleDemandResponse> {
  const params = new URLSearchParams({ requirementType });
  if (seniority !== 'ALL') {
    params.set('seniority', seniority);
  }
  return requestJson<RoleDemandResponse>(
    `/api/v1/roles/${encodeURIComponent(roleCode)}/demand?${params.toString()}`,
    signal,
  );
}

export interface EvidenceQueryParams {
  roleCode: string;
  skillId: number;
  requirementType: RequirementTypeFilter;
  seniority?: SeniorityFilter;
  coSkillId?: number | null;
  companyName?: string | null;
  periodBucket?: string | null;
  page?: number;
  size?: number;
}

export function fetchEvidence(
  {
    roleCode,
    skillId,
    requirementType,
    seniority = 'ALL',
    coSkillId = null,
    companyName = null,
    periodBucket = null,
    page = 0,
    size = 20,
  }: EvidenceQueryParams,
  signal?: AbortSignal,
): Promise<EvidenceResponse> {
  const params = new URLSearchParams({
    requirementType,
    page: String(page),
    size: String(size),
  });
  if (seniority !== 'ALL') {
    params.set('seniority', seniority);
  }
  if (coSkillId !== null && coSkillId > 0) {
    params.set('coSkillId', String(coSkillId));
  }
  if (companyName) {
    params.set('companyName', companyName);
  }
  if (periodBucket) {
    params.set('periodBucket', periodBucket);
  }
  return requestJson<EvidenceResponse>(
    `/api/v1/roles/${encodeURIComponent(roleCode)}/items/${encodeURIComponent(String(skillId))}/evidence?${params.toString()}`,
    signal,
  );
}

export function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return requestJson<HealthResponse>('/api/v1/health', signal);
}

export function fetchSkillAssociations(
  roleCode: string,
  skillId: number,
  seniority: SeniorityFilter = 'ALL',
  limit = 5,
  signal?: AbortSignal,
): Promise<SkillAssociationsResponse> {
  const params = new URLSearchParams({ limit: String(limit) });
  if (seniority !== 'ALL') {
    params.set('seniority', seniority);
  }
  return requestJson<SkillAssociationsResponse>(
    `/api/v1/roles/${encodeURIComponent(roleCode)}/associations/${encodeURIComponent(String(skillId))}?${params.toString()}`,
    signal,
  );
}

export function fetchRoleComparison(
  roleCodes: string[],
  requirementType: RequirementTypeFilter = 'ALL',
  seniority: SeniorityFilter = 'ALL',
  signal?: AbortSignal,
): Promise<RoleComparisonResponse> {
  const params = new URLSearchParams({
    roleCodes: roleCodes.join(','),
    requirementType,
  });
  if (seniority !== 'ALL') {
    params.set('seniority', seniority);
  }
  return requestJson<RoleComparisonResponse>(
    `/api/v1/compare/roles?${params.toString()}`,
    signal,
  );
}
