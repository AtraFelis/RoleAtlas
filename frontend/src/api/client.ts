import type {
  ApiErrorResponse,
  EvidenceResponse,
  HealthResponse,
  RequirementTypeFilter,
  RoleDemandResponse,
  RolesResponse,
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

async function requestJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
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

export function fetchRoles(signal?: AbortSignal): Promise<RolesResponse> {
  return requestJson<RolesResponse>('/api/v1/roles', signal);
}

export function fetchRoleDemand(
  roleCode: string,
  requirementType: RequirementTypeFilter,
  signal?: AbortSignal,
): Promise<RoleDemandResponse> {
  const params = new URLSearchParams({ requirementType });
  return requestJson<RoleDemandResponse>(
    `/api/v1/roles/${encodeURIComponent(roleCode)}/demand?${params.toString()}`,
    signal,
  );
}

export interface EvidenceQueryParams {
  roleCode: string;
  skillId: number;
  requirementType: RequirementTypeFilter;
  page?: number;
  size?: number;
}

export function fetchEvidence(
  { roleCode, skillId, requirementType, page = 0, size = 20 }: EvidenceQueryParams,
  signal?: AbortSignal,
): Promise<EvidenceResponse> {
  const params = new URLSearchParams({
    requirementType,
    page: String(page),
    size: String(size),
  });
  return requestJson<EvidenceResponse>(
    `/api/v1/roles/${encodeURIComponent(roleCode)}/items/${encodeURIComponent(String(skillId))}/evidence?${params.toString()}`,
    signal,
  );
}

export function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return requestJson<HealthResponse>('/api/v1/health', signal);
}
