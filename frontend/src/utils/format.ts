import type {
  AtsType,
  PostingStatus,
  RequirementType,
  RequirementTypeFilter,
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

export function parseRequirementTypeFilter(
  raw: string | null,
): RequirementTypeFilter {
  if (raw === 'REQUIRED' || raw === 'PREFERRED' || raw === 'ALL') {
    return raw;
  }
  return 'ALL';
}

export function parseSkillIdParam(raw: string | null): number | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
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
