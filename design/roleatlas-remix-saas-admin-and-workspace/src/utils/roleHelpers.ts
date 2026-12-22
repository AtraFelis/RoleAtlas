import {
  DEFAULT_RECOMMENDED_ROLE_IDS,
  KEYWORDS,
  RECOMMENDED_ROLE_SLOT_COUNT,
  ROLES,
  STACK_FREQUENCIES,
  getRole,
  isValidExperience,
  isValidRole,
} from '../data/mockData';
import type {
  CrossRoleSkillMatch,
  ExperienceId,
  KeywordRow,
  KeywordSortKey,
  RecommendationResult,
  ReqFilter,
  RoleId,
  RoleInfo,
  SortDirection,
  StackItem,
} from '../types/roleAtlas';

export const THEME_STORAGE_KEY = 'roleatlas.theme';
export const OWNED_SKILLS_STORAGE_KEY = 'roleatlas.ownedSkills.v1';
const ROLE_AFFINITY_COOKIE = 'ra_role_affinity';

/* ========================================================================
   URL Query (?role=...&exp=...) Synchronization
   ======================================================================== */
export function readRoleFromUrl(): RoleId {
  try {
    const params = new URLSearchParams(window.location.search);
    const r = (params.get('role') || 'all').toLowerCase().trim();
    if (isValidRole(r)) return r;
  } catch {
    // Ignore malformed URL environments
  }
  return 'all';
}

export function readExperienceFromUrl(): ExperienceId {
  try {
    const params = new URLSearchParams(window.location.search);
    const exp = (params.get('exp') || 'all').toLowerCase().trim();
    if (isValidExperience(exp)) return exp;
  } catch {
    // Ignore malformed URL environments
  }
  return 'all';
}

export function writeFiltersToUrl(
  roleId: RoleId,
  expId: ExperienceId,
  replaceOnly = false
): void {
  try {
    const url = new URL(window.location.href);
    if (!roleId || roleId === 'all') {
      url.searchParams.delete('role');
    } else {
      url.searchParams.set('role', roleId);
    }
    if (!expId || expId === 'all') {
      url.searchParams.delete('exp');
    } else {
      url.searchParams.set('exp', expId);
    }
    const nextUrl = url.pathname + url.search + url.hash;
    const historyState = { role: roleId, exp: expId };
    if (replaceOnly) {
      window.history.replaceState(historyState, '', nextUrl);
    } else {
      window.history.pushState(historyState, '', nextUrl);
    }
  } catch {
    // Safe fallback in restricted history environments
  }
}

export function getCurrentQueryLabel(roleId: RoleId, expId: ExperienceId): string {
  const parts: string[] = [];
  if (roleId && roleId !== 'all') parts.push(`role=${roleId}`);
  if (expId && expId !== 'all') parts.push(`exp=${expId}`);
  if (!parts.length) return '?role=all (전체)';
  return `?${parts.join('&')}`;
}

/* ========================================================================
   [사용자 기반 추천 직군 슬롯 (비고정 / 동적 추천 아키텍처)]
   상단 필터의 직군 4개 탭('전체' 제외)은 고정 하드코딩하지 않고,
   사용자 컨텍스트에 따라 동적으로 추천된 4개 직군을 주입하는 구조로 설계합니다.

   향후 추천 파이프라인 연동 우선순위:
   1) 로그인 사용자 기반 추천 (Server API):
      - 사용자 프로필(관심 직무·연차·보유 기술) 및 최근 열람/북마크 공고 로그를 기반으로
        백엔드 추천 엔드포인트(예: GET /api/recommendations/roles?limit=4)에서
        추천 직군 ID 배열 4개를 응답받아 아래 slotIds에 주입합니다.
   2) 비로그인 사용자 기반 추천 (Cookie / Local Behavioral Affinity):
      - 쿠키(ra_role_affinity)에 최근 직군 검색·조회 빈도와 최신성(recency) 가중치를 기록하고,
        재방문 시 상위 4개 관심 직군을 추천 탭으로 동적 노출합니다.
   3) Cold Start Fallback:
      - 로그인 정보 및 쿠키 이력이 없는 첫 방문자는 DEFAULT_RECOMMENDED_ROLE_IDS
        상위 4개 인기 직군을 기본으로 표시합니다.
   ======================================================================== */
export function readRoleAffinityCookie(): Record<string, number> {
  try {
    const cookies = document.cookie ? document.cookie.split(';') : [];
    for (const cookie of cookies) {
      const [key, val] = cookie.trim().split('=');
      if (key === ROLE_AFFINITY_COOKIE && val) {
        const parsed = JSON.parse(decodeURIComponent(val));
        if (parsed && typeof parsed === 'object') return parsed as Record<string, number>;
      }
    }
  } catch {
    // Ignore invalid cookie payloads
  }
  return {};
}

export function recordRoleVisitSignal(roleId: RoleId): void {
  if (!roleId || roleId === 'all') return;
  /* 비로그인 쿠키 기반 직군 관심도 누적 (로그인 연동 시 서버 이벤트 API로 병행 전송) */
  try {
    const affinity = readRoleAffinityCookie();
    affinity[roleId] = (Number(affinity[roleId]) || 0) + 1;
    const encoded = encodeURIComponent(JSON.stringify(affinity));
    document.cookie = `${ROLE_AFFINITY_COOKIE}=${encoded}; path=/; max-age=${60 * 60 * 24 * 30}; SameSite=Lax`;
  } catch {
    // Ignore cookie restrictions
  }
}

export function getRecommendedRoleTabs(activeRole: RoleId): RoleInfo[] {
  const allTab = getRole('all');
  const slotLimit = RECOMMENDED_ROLE_SLOT_COUNT;

  /*
    TODO(user-recommendation):
    로그인 세션이 존재할 경우 서버 추천 API(GET /api/recommendations/roles)의
    직군 ID 4개를 최우선으로 사용하세요.
    현재는 쿠키(ra_role_affinity) 관심도 점수 + 기본 폴백 목록으로 4개 슬롯을 구성합니다.
  */
  const affinity = readRoleAffinityCookie();
  const candidateIds = ROLES.filter((r) => r.id !== 'all').map(
    (r) => r.id as Exclude<RoleId, 'all'>
  );
  const hasAffinity = Object.keys(affinity).length > 0;

  const recommendedIds = [...candidateIds]
    .sort((a, b) => {
      if (hasAffinity) {
        const scoreDiff = (Number(affinity[b]) || 0) - (Number(affinity[a]) || 0);
        if (scoreDiff !== 0) return scoreDiff;
      }
      return DEFAULT_RECOMMENDED_ROLE_IDS.indexOf(a) - DEFAULT_RECOMMENDED_ROLE_IDS.indexOf(b);
    })
    .slice(0, slotLimit);

  /* 사용자가 직군 검색 또는 URL(?role=...)로 추천 4개 외 직군을 선택한 경우 마지막 슬롯에 보장 */
  if (
    activeRole !== 'all' &&
    isValidRole(activeRole) &&
    !recommendedIds.includes(activeRole)
  ) {
    recommendedIds[slotLimit - 1] = activeRole;
  }

  return [allTab, ...recommendedIds.map((id) => getRole(id))];
}

export function searchRoles(queryText: string): RoleInfo[] {
  const q = queryText.trim().toLowerCase();
  if (!q) {
    return ROLES.filter((r) => r.id !== 'all');
  }
  return ROLES.filter((r) => {
    const hay = [r.id, r.label, r.shortLabel, r.leadSkill, r.aliases.join(' ')]
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });
}

/* ========================================================================
   Owned Skills Persistence & Recommendation Computation
   ======================================================================== */
export function loadOwnedSkills(): Partial<Record<RoleId, string[]>> {
  try {
    const raw = window.localStorage.getItem(OWNED_SKILLS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as Partial<Record<RoleId, string[]>>;
    }
  } catch {
    // Ignore storage read errors
  }
  return {};
}

export function saveOwnedSkills(data: Partial<Record<RoleId, string[]>>): void {
  try {
    window.localStorage.setItem(OWNED_SKILLS_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage write errors
  }
}

export function getSkillPctForExperience(item: StackItem, exp: ExperienceId): number {
  if (exp === 'junior') return item.juniorPct;
  if (exp === 'senior') return item.seniorPct;
  return item.totalPct;
}

export function getRolePostingsForExperience(role: RoleInfo, exp: ExperienceId): number {
  if (exp === 'junior') return role.juniorPostings;
  if (exp === 'senior') return role.seniorPostings;
  return role.postings;
}

export function computeRecommendationState(
  stacks: StackItem[],
  ownedSet: Record<string, boolean>,
  exp: ExperienceId
): RecommendationResult {
  const totalCount = stacks.length;
  let ownedCount = 0;
  let weightedTotal = 0;
  let weightedOwned = 0;
  const missing: StackItem[] = [];

  for (const item of stacks) {
    const pct = getSkillPctForExperience(item, exp);
    weightedTotal += pct;
    if (ownedSet[item.name]) {
      ownedCount++;
      weightedOwned += pct;
    } else {
      missing.push(item);
    }
  }

  const readinessPct =
    weightedTotal > 0 ? Math.round((weightedOwned / weightedTotal) * 100) : 0;

  /* 현재 직군·연차 기준 출현 빈도가 가장 높은 미보유 핵심 기술 3개 추출 후 학습 단계 순으로 정렬 */
  const top3 = [...missing]
    .sort((a, b) => {
      const pctDiff = getSkillPctForExperience(b, exp) - getSkillPctForExperience(a, exp);
      if (pctDiff !== 0) return pctDiff;
      if (a.stage !== b.stage) return a.stage - b.stage;
      return b.requiredPct - a.requiredPct;
    })
    .slice(0, 3)
    .sort((a, b) => {
      const stageDiff = a.stage - b.stage;
      if (stageDiff !== 0) return stageDiff;
      return getSkillPctForExperience(b, exp) - getSkillPctForExperience(a, exp);
    });

  return {
    totalCount,
    ownedCount,
    readinessPct,
    top3,
  };
}

/* ========================================================================
   [향후 직군·역량 카탈로그 확장 구조]
   - MVP 단계에서는 IT 직군(STACK_FREQUENCIES)의 기술 스택을 기본 카탈로그로 검색합니다.
   - 추후 디자인·기획·마케팅·금융 등 비IT 직군 확장 시 통합 역량 검색 API
     (예: GET /api/skills/catalog?q=...)로 교체하면 동일한 UI로 확장됩니다.
   ======================================================================== */
export function getCrossRoleSkillMatches(
  activeRole: RoleId,
  queryLower: string,
  excludeNamesMap: Record<string, boolean>
): CrossRoleSkillMatch[] {
  if (!queryLower) return [];
  const seen: Record<string, boolean> = {};
  const results: CrossRoleSkillMatch[] = [];

  (Object.keys(STACK_FREQUENCIES) as RoleId[]).forEach((rId) => {
    if (rId === 'all' || rId === activeRole) return;
    const roleLabel = getRole(rId).label;
    for (const item of STACK_FREQUENCIES[rId]) {
      const key = item.name.toLowerCase();
      if (excludeNamesMap[key] || seen[key]) continue;
      const hay = [item.name, item.category, item.comboWith.join(' ')].join(' ').toLowerCase();
      if (hay.includes(queryLower)) {
        seen[key] = true;
        results.push({ name: item.name, subLabel: roleLabel });
      }
    }
  });

  return results.slice(0, 6);
}

/* ========================================================================
   Keyword Filtering, Sorting & CSV Export
   ======================================================================== */
export function filterAndSortKeywords(
  role: RoleId,
  reqFilter: ReqFilter,
  search: string,
  sortBy: KeywordSortKey | null,
  sortDir: SortDirection | null
): KeywordRow[] {
  const q = search.trim().toLowerCase();

  const filtered = KEYWORDS.filter((row) => {
    if (role !== 'all' && row.role !== role) return false;
    if (reqFilter !== 'all' && row.requirementType !== reqFilter) return false;
    if (q) {
      const hay = [
        row.keyword,
        row.roleLabel,
        row.category,
        row.requirementType,
        row.sampleCompanyTypes,
        row.relatedSkills.join(' '),
        row.sampleSnippets.join(' '),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (!sortBy || !sortDir) {
    return filtered;
  }

  const dir = sortDir === 'asc' ? 1 : -1;

  return [...filtered].sort((a, b) => {
    const av = a[sortBy];
    const bv = b[sortBy];
    if (typeof av === 'string' && typeof bv === 'string') {
      return av.localeCompare(bv, 'ko') * dir;
    }
    return ((Number(av) || 0) - (Number(bv) || 0)) * dir;
  });
}

export function formatSignedDelta(val: number): string {
  if (val > 0) return `+${val.toFixed(1)}%p`;
  if (val < 0) return `${val.toFixed(1)}%p`;
  return '0.0%p';
}

export function exportKeywordsCsv(
  rows: KeywordRow[],
  role: RoleId,
  experience: ExperienceId
): void {
  const headers = [
    '키워드',
    '직무',
    '카테고리',
    '구분',
    '출현빈도(%)',
    '필수비율(%)',
    '공고수(건)',
    '신입요구(%)',
    '경력요구(%)',
    '30일증감(%p)',
    '연관기술',
  ];
  const lines = [headers.join(',')];

  for (const r of rows) {
    const cols = [
      r.keyword,
      r.roleLabel,
      r.category,
      r.requirementType,
      r.frequencyPct,
      r.requiredSharePct,
      r.mentions,
      r.juniorPct,
      r.seniorPct,
      r.trendDelta,
      r.relatedSkills.join(' / '),
    ].map((c) => {
      const s = String(c ?? '');
      if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
      return s;
    });
    lines.push(cols.join(','));
  }

  const blob = new Blob([`\uFEFF${lines.join('\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `roleatlas-${role}-${experience}-keywords.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
