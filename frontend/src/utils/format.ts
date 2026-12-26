import type {
  AtsType,
  PostingStatus,
  RequirementType,
  RequirementTypeFilter,
  SeniorityFilter,
} from '../api/types';

export const REQUIREMENT_FILTER_OPTIONS: {
  value: RequirementTypeFilter;
  label: string;
}[] = [
  { value: 'ALL', label: '전체' },
  { value: 'REQUIRED', label: '필수' },
  { value: 'PREFERRED', label: '우대' },
];

export const REQUIREMENT_FILTER_LABELS: Record<RequirementTypeFilter, string> = {
  ALL: '전체',
  REQUIRED: '필수',
  PREFERRED: '우대',
};

export const SENIORITY_FILTER_OPTIONS: {
  value: SeniorityFilter;
  label: string;
}[] = [
  { value: 'ALL', label: '전체' },
  { value: 'ENTRY_INTERN', label: '신입·인턴' },
  { value: 'JUNIOR', label: '주니어' },
  { value: 'EXPERIENCED', label: '경력' },
];

export const SENIORITY_FILTER_LABELS: Record<SeniorityFilter, string> = {
  ALL: '전체',
  ENTRY_INTERN: '신입·인턴',
  JUNIOR: '주니어',
  EXPERIENCED: '경력',
};

export const REQUIREMENT_TYPE_LABELS: Record<RequirementType, string> = {
  REQUIRED: '필수',
  PREFERRED: '우대',
  UNSPECIFIED: '미구분',
};

export const POSTING_STATUS_LABELS: Record<PostingStatus, string> = {
  OPEN: '모집 중',
  CLOSED: '마감됨',
  UNAVAILABLE: '원문 확인 불가',
};

export const ATS_LABELS: Record<AtsType, string> = {
  GREENHOUSE: 'Greenhouse',
  LEVER: 'Lever',
  ASHBY: 'Ashby',
};

export const ROLE_SEARCH_ALIASES: Record<string, string[]> = {
  BACKEND: ['백엔드', '서버', '서버 개발자', 'backend', 'server', 'api', 'java', 'spring'],
  FRONTEND: ['프런트엔드', '프론트엔드', '웹 프론트', 'frontend', 'web', 'react', 'ui'],
  FULLSTACK: ['풀스택', 'fullstack', 'full-stack', '웹 개발자'],
  MOBILE: ['모바일', '안드로이드', 'ios', 'android', 'flutter', 'react native', '앱 개발자'],
  DATA_AI_ML: ['데이터', 'ai', 'ml', '머신러닝', '데이터 엔지니어', '데이터 사이언티스트', 'mlops', 'llm'],
  DEVOPS_INFRA: ['데브옵스', '인프라', '클라우드', 'sre', 'devops', 'platform', 'kubernetes'],
  SECURITY: ['보안', '정보보안', 'security', 'infosec', 'devsecops', '보안 엔지니어'],
  QA_TEST: ['qa', '테스트', '품질', 'sdet', 'test engineer', '자동화 테스트'],
  EMBEDDED_GAME: ['임베디드', '펌웨어', '게임', 'embedded', 'firmware', 'game', '로보틱스'],
  OTHER: ['기타', '미분류', 'other', '솔루션 아키텍트', 'fde'],
};

export interface ParsedParamResult<T> {
  value: T;
  wasInvalid: boolean;
}

export function parseRequirementTypeFilterWithStatus(
  raw: string | null,
): ParsedParamResult<RequirementTypeFilter> {
  if (raw === null || raw === '') {
    return { value: 'ALL', wasInvalid: false };
  }
  const normalized = raw.trim().toUpperCase();
  if (
    normalized === 'ALL' ||
    normalized === 'REQUIRED' ||
    normalized === 'PREFERRED'
  ) {
    return { value: normalized, wasInvalid: false };
  }
  return { value: 'ALL', wasInvalid: true };
}

export function parseRequirementTypeFilter(
  raw: string | null,
): RequirementTypeFilter {
  return parseRequirementTypeFilterWithStatus(raw).value;
}

export function parseSeniorityFilterWithStatus(
  raw: string | null,
): ParsedParamResult<SeniorityFilter> {
  if (raw === null || raw === '') {
    return { value: 'ALL', wasInvalid: false };
  }
  const normalized = raw.trim().toUpperCase();
  if (
    normalized === 'ALL' ||
    normalized === 'ENTRY_INTERN' ||
    normalized === 'JUNIOR' ||
    normalized === 'EXPERIENCED'
  ) {
    return { value: normalized, wasInvalid: false };
  }
  return { value: 'ALL', wasInvalid: true };
}

export function parseSkillIdParamWithStatus(
  raw: string | null,
): ParsedParamResult<number | null> {
  if (raw === null || raw === '') {
    return { value: null, wasInvalid: false };
  }
  if (!/^\d+$/.test(raw)) {
    return { value: null, wasInvalid: true };
  }
  const parsed = Number(raw);
  if (Number.isSafeInteger(parsed) && parsed > 0) {
    return { value: parsed, wasInvalid: false };
  }
  return { value: null, wasInvalid: true };
}

export function parseSkillIdParam(raw: string | null): number | null {
  return parseSkillIdParamWithStatus(raw).value;
}

export function formatKstDateTime(iso: string | null): string {
  if (!iso) return '아직 수집 기록 없음';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '아직 수집 기록 없음';
  return new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatPercentage(value: number | null): string | null {
  if (value === null || !Number.isFinite(value)) return null;
  return Number.isInteger(value) ? `${value}%` : `${value.toFixed(1)}%`;
}

export function formatSafeHttpUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
