import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from './App';
import type {
  PersonalGapItemDto,
  PersonalGapRecommendationDto,
  PersonalGapRequest,
  PersonalGapResponse,
} from './api/personalGapApi';
import {
  JAVA_REQUIRED_EVIDENCE_12,
  MOCK_ROLES_RESPONSE,
} from './test/fixtures';
import { userProfileStore } from './utils/userProfileStore';

const FEATURES_ENABLED = {
  computedAt: '2026-12-26T00:00:00Z',
  features: {
    trends: {
      enabled: false,
      currentCount: 1,
      requiredCount: 2,
      reasonCode: 'INSUFFICIENT_MONTHS',
    },
    companies: {
      enabled: false,
      currentCount: 0,
      requiredCount: 1,
      reasonCode: 'INSUFFICIENT_COMPANIES',
    },
    experienceGap: {
      enabled: false,
      currentCount: 0,
      requiredCount: 1,
      reasonCode: 'INSUFFICIENT_SENIORITY_SAMPLE',
    },
    roleComparison: {
      enabled: true,
      currentCount: 40,
      requiredCount: 1,
      reasonCode: 'READY',
    },
    personalGap: {
      enabled: true,
      currentCount: 40,
      requiredCount: 1,
      reasonCode: 'READY',
    },
  },
};

const SKILL_CATALOG = {
  skills: [
    {
      skillId: 101,
      canonicalName: 'Java',
      itemType: 'TECH_STACK',
      aliases: ['java', 'jdk', 'java 21'],
    },
    {
      skillId: 102,
      canonicalName: 'Spring',
      itemType: 'TECH_STACK',
      aliases: ['spring', 'spring boot', 'springboot'],
    },
    {
      skillId: 103,
      canonicalName: 'Kubernetes',
      itemType: 'TECH_STACK',
      aliases: ['kubernetes', 'k8s'],
    },
    {
      skillId: 104,
      canonicalName: 'PostgreSQL',
      itemType: 'TECH_STACK',
      aliases: ['postgresql', 'postgres'],
    },
    {
      skillId: 201,
      canonicalName: '대규모 트래픽 처리',
      itemType: 'COMPETENCY',
      aliases: ['high-traffic handling', '트래픽'],
    },
  ],
};

const BACKEND_ITEMS: PersonalGapItemDto[] = [
  {
    skillId: 101,
    canonicalName: 'Java',
    itemType: 'TECH_STACK',
    postingCount: 32,
    percentage: 80,
    requiredCount: 28,
    requiredPct: 70,
    preferredCount: 4,
    preferredPct: 10,
  },
  {
    skillId: 102,
    canonicalName: 'Spring',
    itemType: 'TECH_STACK',
    postingCount: 24,
    percentage: 60,
    requiredCount: 20,
    requiredPct: 50,
    preferredCount: 4,
    preferredPct: 10,
  },
  {
    skillId: 201,
    canonicalName: '대규모 트래픽 처리',
    itemType: 'COMPETENCY',
    postingCount: 16,
    percentage: 40,
    requiredCount: 12,
    requiredPct: 30,
    preferredCount: 4,
    preferredPct: 10,
  },
  {
    skillId: 103,
    canonicalName: 'Kubernetes',
    itemType: 'TECH_STACK',
    postingCount: 12,
    percentage: 30,
    requiredCount: 8,
    requiredPct: 20,
    preferredCount: 4,
    preferredPct: 10,
  },
  {
    skillId: 104,
    canonicalName: 'PostgreSQL',
    itemType: 'TECH_STACK',
    postingCount: 8,
    percentage: 20,
    requiredCount: 2,
    requiredPct: 5,
    preferredCount: 6,
    preferredPct: 15,
  },
];

const TIPS: Record<number, { tip: string; source: 'CURATED' | 'RULE_FALLBACK'; co: { skillId: number; canonicalName: string }[] }> = {
  101: {
    tip: '동시성 컬렉션과 JVM GC 프로파일링을 실습해 보세요.',
    source: 'CURATED',
    co: [
      { skillId: 102, canonicalName: 'Spring' },
      { skillId: 104, canonicalName: 'PostgreSQL' },
    ],
  },
  102: {
    tip: '트랜잭션 경계와 슬라이스 테스트를 적용한 API를 구현해 보세요.',
    source: 'CURATED',
    co: [
      { skillId: 101, canonicalName: 'Java' },
      { skillId: 201, canonicalName: '대규모 트래픽 처리' },
    ],
  },
  201: {
    tip: '부하 테스트 도구로 병목을 측정하고 캐시·큐 개선 효과를 기록해 보세요.',
    source: 'CURATED',
    co: [
      { skillId: 101, canonicalName: 'Java' },
      { skillId: 102, canonicalName: 'Spring' },
    ],
  },
  103: {
    tip: 'Deployment·Service·Ingress와 프로브 설정으로 무중단 롤링 배포를 실습해 보세요.',
    source: 'CURATED',
    co: [{ skillId: 101, canonicalName: 'Java' }],
  },
  104: {
    tip: 'PostgreSQL은(는) 백엔드 공고의 20%에서 요구되며 Java와 함께 자주 등장합니다.',
    source: 'RULE_FALLBACK',
    co: [{ skillId: 101, canonicalName: 'Java' }],
  },
};

function buildMockPersonalGapResponse(
  req: PersonalGapRequest,
): PersonalGapResponse {
  const ownedSet = new Set(req.ownedSkillIds ?? []);
  const roleMeta =
    MOCK_ROLES_RESPONSE.roles.find((r) => r.roleCode === req.targetRoleCode) ??
    MOCK_ROLES_RESPONSE.roles[0];
  const seniority = req.seniority ?? 'ALL';

  const items = BACKEND_ITEMS;
  const matchedTech = items.filter(
    (i) => i.itemType === 'TECH_STACK' && ownedSet.has(i.skillId),
  );
  const missingTech = items.filter(
    (i) => i.itemType === 'TECH_STACK' && !ownedSet.has(i.skillId),
  );
  const matchedComp = items.filter(
    (i) => i.itemType === 'COMPETENCY' && ownedSet.has(i.skillId),
  );
  const missingComp = items.filter(
    (i) => i.itemType === 'COMPETENCY' && !ownedSet.has(i.skillId),
  );

  const missingAll = [...missingTech, ...missingComp].sort(
    (a, b) =>
      (b.requiredPct ?? -1) - (a.requiredPct ?? -1) ||
      (b.percentage ?? -1) - (a.percentage ?? -1),
  );

  const topRecommendations: PersonalGapRecommendationDto[] = missingAll
    .slice(0, 3)
    .map((item, idx) => {
      const reqPct = item.requiredPct ?? 0;
      const prefPct = item.preferredPct ?? 0;
      const appPct = item.percentage ?? 0;
      const stageLabel =
        reqPct >= prefPct && reqPct >= 25
          ? '1단계 · 필수 핵심'
          : reqPct >= prefPct || appPct >= 20
            ? '2단계 · 실무 확장'
            : '3단계 · 심화·우대';
      const meta = TIPS[item.skillId];
      return {
        rank: idx + 1,
        skillId: item.skillId,
        canonicalName: item.canonicalName,
        itemType: item.itemType,
        stageLabel,
        appearancePct: item.percentage,
        requiredPct: item.requiredPct,
        preferredPct: item.preferredPct,
        postingCount: item.postingCount,
        actionTip: meta.tip,
        tipSource: meta.source,
        coOccurringSkills: meta.co,
      };
    });

  const totalWeight = items.reduce((sum, i) => sum + (i.percentage ?? 0), 0);
  const ownedWeight = items
    .filter((i) => ownedSet.has(i.skillId))
    .reduce((sum, i) => sum + (i.percentage ?? 0), 0);
  const backendMatchPct =
    totalWeight > 0 ? Math.round((ownedWeight * 1000) / totalWeight) / 10 : 0;

  const crossRoleMatches = MOCK_ROLES_RESPONSE.roles.map((r) => ({
    roleCode: r.roleCode,
    roleName: r.roleName,
    totalPostings: r.totalPostings,
    matchedCount:
      r.roleCode === 'BACKEND'
        ? matchedTech.length + matchedComp.length
        : r.totalPostings > 0 && ownedSet.size > 0
          ? 1
          : 0,
    totalRequiredItems: r.totalPostings > 0 ? 5 : 0,
    weightedMatchPct:
      r.totalPostings === 0
        ? null
        : r.roleCode === 'BACKEND'
          ? backendMatchPct
          : ownedSet.size > 0
            ? 20.0
            : 0.0,
  }));

  return {
    targetRoleCode: roleMeta.roleCode,
    targetRoleName: roleMeta.roleName,
    appliedSeniority: seniority,
    totalPostings: seniority === 'ALL' ? roleMeta.totalPostings : 4,
    excludedUnspecifiedCount: seniority === 'ALL' ? 0 : 8,
    lowSampleWarning: seniority !== 'ALL',
    matchedTechStacks: matchedTech,
    missingTechStacks: missingTech,
    matchedCompetencies: matchedComp,
    missingCompetencies: missingComp,
    topRecommendations,
    crossRoleMatches,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function installPersonalGapFetchMock() {
  const analyzeRequests: PersonalGapRequest[] = [];
  const fetchSpy = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();

      if (url === '/api/v1/features') {
        return jsonResponse(FEATURES_ENABLED);
      }
      if (url === '/api/v1/skills/catalog') {
        return jsonResponse(SKILL_CATALOG);
      }
      if (url === '/api/v1/roles') {
        return jsonResponse(MOCK_ROLES_RESPONSE);
      }
      if (url === '/api/v1/personal-gap/analyze' && init?.method === 'POST') {
        const parsed = JSON.parse(String(init.body)) as PersonalGapRequest;
        analyzeRequests.push(parsed);
        return jsonResponse(buildMockPersonalGapResponse(parsed));
      }
      if (url.startsWith('/api/v1/roles/BACKEND/items/101/evidence')) {
        return jsonResponse({
          ...JAVA_REQUIRED_EVIDENCE_12,
          requirementType: 'ALL',
        });
      }
      if (url.startsWith('/api/v1/roles/BACKEND/items/102/evidence')) {
        return jsonResponse({
          ...JAVA_REQUIRED_EVIDENCE_12,
          skillId: 102,
          canonicalName: 'Spring',
          requirementType: 'ALL',
        });
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'not found' }, 404);
    });
  return { fetchSpy, analyzeRequests };
}

function renderPersonalGap(initialEntries: string[] = ['/personal-gap']) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Phase 5E — 무로그인 개인 역량 분석 (INT-014)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    userProfileStore.resetPersonalProfile();
  });

  it('사례 4: k8s 입력 시 Kubernetes로 정규화하고, 사전 미등록 텍스트는 제외 안내와 함께 UserProfileStore로 복원한다', async () => {
    installPersonalGapFetchMock();
    const user = userEvent.setup();
    const first = renderPersonalGap();

    const combo = await screen.findByRole('combobox', {
      name: '보유 기술 또는 별칭 검색',
    });

    // Type alias "k8s" -> matches Kubernetes and adds skillId 103
    await user.type(combo, 'k8s');
    const listbox = await screen.findByRole('listbox', {
      name: '기술·역량 검색 결과',
    });
    expect(within(listbox).getByText('Kubernetes')).toBeInTheDocument();
    expect(within(listbox).getByText('(별칭: k8s)')).toBeInTheDocument();

    await user.keyboard('{Enter}');

    const ownedList = await screen.findByRole('list', {
      name: '보유 기술 및 역량 목록',
    });
    expect(within(ownedList).getByText('Kubernetes')).toBeInTheDocument();
    expect(userProfileStore.getPersonalProfile().ownedSkillIds).toContain(103);

    // Type uncatalogued text -> add as custom tag with exclusion notice
    await user.type(combo, 'MyCustomFramework');
    await user.click(
      screen.getByRole('button', { name: '사용자 태그로 추가' }),
    );

    const customNoticeBox = screen.getByRole('note');
    expect(
      within(customNoticeBox).getByText(
        /현재 공고 사전에 없어 통계 매칭에서 제외됩니다/,
      ),
    ).toBeInTheDocument();
    const customList = screen.getByRole('list', {
      name: '사전 미등록 사용자 태그',
    });
    expect(within(customList).getByText('MyCustomFramework')).toBeInTheDocument();
    expect(userProfileStore.getPersonalProfile().customSkillLabels).toEqual([
      'MyCustomFramework',
    ]);

    // Unmount and remount to confirm restoration via UserProfileStore
    first.unmount();
    renderPersonalGap();

    const restoredOwned = await screen.findByRole('list', {
      name: '보유 기술 및 역량 목록',
    });
    expect(within(restoredOwned).getByText('Kubernetes')).toBeInTheDocument();
    const restoredCustom = screen.getByRole('list', {
      name: '사전 미등록 사용자 태그',
    });
    expect(
      within(restoredCustom).getByText('MyCustomFramework'),
    ).toBeInTheDocument();
  });

  it('사례 5: 보유 체크 시 Top 3가 실시간 갱신되고 근거 공고 보기 및 10개 직군 교차 검색이 동작한다', async () => {
    const { analyzeRequests } = installPersonalGapFetchMock();
    const user = userEvent.setup();
    renderPersonalGap();

    const top3Section = await screen.findByRole('region', {
      name: '지금 보완할 추천 역량 Top 3',
    });

    // Initially Top 3 starts with Java (#1), Spring (#2), 대규모 트래픽 처리 (#3)
    expect(
      within(top3Section).getByRole('heading', { level: 3, name: 'Java' }),
    ).toBeInTheDocument();
    expect(
      within(top3Section).getByRole('heading', { level: 3, name: 'Spring' }),
    ).toBeInTheDocument();
    expect(
      within(top3Section).getByRole('heading', {
        level: 3,
        name: '대규모 트래픽 처리',
      }),
    ).toBeInTheDocument();
    expect(within(top3Section).getByText('공고 출현 80%')).toBeInTheDocument();
    expect(
      within(top3Section).getAllByText('1단계 · 필수 핵심').length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      within(top3Section).getByText(/Spring · PostgreSQL/),
    ).toBeInTheDocument();

    // Check Java in quick checkboxes -> Java immediately excluded from Top 3, Kubernetes promoted
    const javaCheckbox = screen.getByRole('checkbox', { name: /Java/ });
    await user.click(javaCheckbox);

    await waitFor(() => {
      expect(
        within(top3Section).queryByRole('heading', { level: 3, name: 'Java' }),
      ).not.toBeInTheDocument();
    });
    expect(
      within(top3Section).getByRole('heading', {
        level: 3,
        name: 'Kubernetes',
      }),
    ).toBeInTheDocument();
    expect(within(top3Section).getByText('2단계 · 실무 확장')).toBeInTheDocument();

    // Click 근거 공고 보기 → on #1 (Spring) opens EvidenceDrawer
    const evidenceButtons = within(top3Section).getAllByRole('button', {
      name: '근거 공고 보기 →',
    });
    await user.click(evidenceButtons[0]);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Spring')).toBeInTheDocument();
    expect(
      within(dialog).getByText('근거 공고 12건 (중복 통합 기준 1:1 일치)'),
    ).toBeInTheDocument();
    await user.click(
      within(dialog).getByRole('button', { name: '근거 패널 닫기' }),
    );

    // Cross-role table shows all 10 IT roles with weighted %, matched count, and total postings
    const crossSection = screen.getByRole('region', {
      name: '타 직군 교차 검색',
    });
    const rows = within(crossSection).getAllByRole('row');
    // 1 header row + 10 IT role rows = 11 rows
    expect(rows).toHaveLength(11);
    const backendRow = rows[1];
    expect(within(backendRow).getByText('34.8%')).toBeInTheDocument();
    expect(within(backendRow).getByText('1 / 5개')).toBeInTheDocument();
    expect(within(backendRow).getByText('40건')).toBeInTheDocument();
    expect(within(crossSection).getByText('집계 표본 없음')).toBeInTheDocument();

    // Clicking another role switches targetRoleCode
    await user.click(
      within(crossSection).getByRole('button', { name: /프런트엔드/ }),
    );
    await waitFor(() => {
      expect(
        analyzeRequests.some((r) => r.targetRoleCode === 'FRONTEND'),
      ).toBe(true);
    });
  });

  it('유효하지 않은 seniority URL 쿼리를 복구하고 경력 필터 변경을 API 요청에 반영한다', async () => {
    const { analyzeRequests } = installPersonalGapFetchMock();
    const user = userEvent.setup();
    renderPersonalGap(['/personal-gap?seniority=INVALID_VAL']);

    expect(
      await screen.findByText(/유효하지 않은 경력 필터/),
    ).toBeInTheDocument();

    const seniorityGroup = screen.getByRole('group', {
      name: '경력 수준 필터',
    });
    await user.click(within(seniorityGroup).getByRole('button', { name: '경력' }));

    await waitFor(() => {
      expect(
        analyzeRequests.some((r) => r.seniority === 'EXPERIENCED'),
      ).toBe(true);
    });
    expect(await screen.findByText(/경력 미명시 8건 제외/)).toBeInTheDocument();
    expect(screen.getByText(/소표본 주의 \(4건\)/)).toBeInTheDocument();
  });

  it('phase5e.css에는 하드코딩된 hex/rgb 색상이 0건이다', () => {
    const css = readFileSync(
      resolve(process.cwd(), 'src/styles/phase5e.css'),
      'utf8',
    );
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/rgba?\(/i);
  });
});
