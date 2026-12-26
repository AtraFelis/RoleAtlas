import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from './App';
import { BACKEND_ALL_DEMAND, MOCK_ROLES_RESPONSE } from './test/fixtures';

const READY_FEATURES = {
  computedAt: '2026-12-26T00:00:00Z',
  features: {
    trends: { enabled: true, currentCount: 4, requiredCount: 2, reasonCode: 'READY' },
    companies: { enabled: true, currentCount: 3, requiredCount: 1, reasonCode: 'READY' },
    experienceGap: { enabled: true, currentCount: 2, requiredCount: 1, reasonCode: 'READY' },
    roleComparison: { enabled: true, currentCount: 50, requiredCount: 1, reasonCode: 'READY' },
    personalGap: { enabled: true, currentCount: 50, requiredCount: 1, reasonCode: 'READY' },
  },
};

const CATALOG_RESPONSE = {
  skills: [
    { skillId: 101, canonicalName: 'Java', itemType: 'TECH_STACK', aliases: ['java'] },
    { skillId: 102, canonicalName: 'PostgreSQL', itemType: 'TECH_STACK', aliases: ['pg'] },
    { skillId: 103, canonicalName: 'Spring', itemType: 'TECH_STACK', aliases: ['spring boot'] },
  ],
};

const JAVA_ASSOC_RESPONSE = {
  roleCode: 'BACKEND',
  roleName: '백엔드',
  appliedSeniority: 'ALL',
  roleTotalPostings: 50,
  baseSkill: { skillId: 101, canonicalName: 'Java', itemType: 'TECH_STACK' },
  basePostingCount: 20,
  minBasePostings: 3,
  sufficientSample: true,
  associatedItems: [
    {
      skillId: 102,
      canonicalName: 'PostgreSQL',
      itemType: 'TECH_STACK',
      coOccurrenceCount: 15,
      coOccurrencePct: 75.0,
    },
  ],
};

const SMALL_ASSOC_RESPONSE = {
  roleCode: 'BACKEND',
  roleName: '백엔드',
  appliedSeniority: 'ALL',
  roleTotalPostings: 50,
  baseSkill: { skillId: 102, canonicalName: 'PostgreSQL', itemType: 'TECH_STACK' },
  basePostingCount: 2,
  minBasePostings: 3,
  sufficientSample: false,
  associatedItems: [],
};

const CO_EVIDENCE_RESPONSE = {
  roleCode: 'BACKEND',
  skillId: 101,
  canonicalName: 'Java',
  requirementType: 'ALL',
  totalCount: 15,
  page: 0,
  size: 20,
  items: [
    {
      postingId: 9001,
      companyName: 'CoExample',
      originalTitle: '백엔드 Java + PostgreSQL 개발자',
      requirementTypes: ['REQUIRED'],
      originalSpellings: ['Java 21'],
      sourceLinks: [
        {
          atsType: 'GREENHOUSE',
          url: 'https://boards.greenhouse.io/coexample/jobs/9001',
          active: true,
        },
      ],
      status: 'OPEN',
      evidenceSnippets: [],
    },
  ],
};

const COMPARE_RESPONSE = {
  requirementType: 'ALL',
  appliedSeniority: 'ALL',
  roles: [
    {
      roleCode: 'BACKEND',
      roleName: '백엔드',
      totalPostings: 40,
      excludedUnspecifiedCount: 0,
      lowSampleWarning: false,
    },
    {
      roleCode: 'FRONTEND',
      roleName: '프런트엔드',
      totalPostings: 10,
      excludedUnspecifiedCount: 0,
      lowSampleWarning: false,
    },
  ],
  sampleSkewWarning: true,
  commonTechStacks: [
    {
      skillId: 102,
      canonicalName: 'PostgreSQL',
      itemType: 'TECH_STACK',
      presentRoleCount: 2,
      roleMetrics: [
        { roleCode: 'BACKEND', postingCount: 20, percentage: 50.0, requiredCount: 12, preferredCount: 8 },
        { roleCode: 'FRONTEND', postingCount: 2, percentage: 20.0, requiredCount: 1, preferredCount: 1 },
      ],
    },
  ],
  distinctTechStacks: [
    {
      skillId: 101,
      canonicalName: 'Java',
      itemType: 'TECH_STACK',
      presentRoleCount: 1,
      roleMetrics: [
        { roleCode: 'BACKEND', postingCount: 30, percentage: 75.0, requiredCount: 24, preferredCount: 6 },
        { roleCode: 'FRONTEND', postingCount: 0, percentage: 0.0, requiredCount: 0, preferredCount: 0 },
      ],
    },
  ],
  commonCompetencies: [],
  distinctCompetencies: [],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderApp(initialEntries: string[]) {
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

describe('Phase 5C — Skill Associations (INT-012) & Role Comparison (INT-013)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('INT-012: 키워드 행 펼침 시 기준 공고 수가 전체 공고와 분리 표시되고 연관 클릭 시 동시 요구 근거 드로어가 열린다', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/v1/features') return jsonResponse(READY_FEATURES);
      if (url === '/api/v1/skills/catalog') return jsonResponse(CATALOG_RESPONSE);
      if (url === '/api/v1/roles') return jsonResponse(MOCK_ROLES_RESPONSE);
      if (url === '/api/v1/roles/BACKEND/demand?requirementType=ALL') {
        return jsonResponse(BACKEND_ALL_DEMAND);
      }
      if (url === '/api/v1/roles/BACKEND/associations/101?limit=5') {
        return jsonResponse(JAVA_ASSOC_RESPONSE);
      }
      if (url === '/api/v1/roles/BACKEND/associations/102?limit=5') {
        return jsonResponse(SMALL_ASSOC_RESPONSE);
      }
      if (
        url ===
        '/api/v1/roles/BACKEND/items/101/evidence?requirementType=ALL&page=0&size=20&coSkillId=102'
      ) {
        return jsonResponse(CO_EVIDENCE_RESPONSE);
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'not found' }, 404);
    });

    const user = userEvent.setup();
    renderApp(['/roles/BACKEND']);

    await screen.findByRole('heading', { level: 1, name: /백엔드/ });

    // Expand Java row in KeywordDetailTable
    const table = screen.getByRole('table');
    await user.click(within(table).getByRole('button', { name: /Java/ }));

    expect(
      await screen.findByText(/전체 직무 50건 중 Java 기준 공고 20건/),
    ).toBeInTheDocument();

    // Click associated PostgreSQL chip -> opens co-occurring EvidenceDrawer (15건)
    await user.click(
      screen.getByRole('button', { name: /PostgreSQL.*15건 \(75%\)/ }),
    );

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/근거 공고 15건/)).toBeInTheDocument();
    expect(within(dialog).getByText(/PostgreSQL 동시 요구 공고/)).toBeInTheDocument();
    expect(
      within(dialog).getByText('백엔드 Java + PostgreSQL 개발자'),
    ).toBeInTheDocument();

    // Close drawer, click "표에서 보기" -> jumps to PostgreSQL row with basePostingCount < 3 notice
    await user.click(within(dialog).getByRole('button', { name: '근거 패널 닫기' }));
    await user.click(screen.getByRole('button', { name: '표에서 보기' }));

    expect(
      await screen.findByText(/기준 공고 2건\(권장 3건 이상\)으로 동시 출현 비율을 표시하지 않습니다/),
    ).toBeInTheDocument();
  });

  it('INT-013: 직무 간 비교는 공통·특화 항목 분리, 표본 수 및 표본 편차 주의 배지와 URL 복구를 지원한다', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/v1/features') return jsonResponse(READY_FEATURES);
      if (url === '/api/v1/roles') return jsonResponse(MOCK_ROLES_RESPONSE);
      if (
        url ===
        '/api/v1/compare/roles?roleCodes=BACKEND%2CFRONTEND&requirementType=ALL'
      ) {
        return jsonResponse(COMPARE_RESPONSE);
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'not found' }, 404);
    });

    renderApp(['/compare?roles=INVALID_ONLY&type=BAD']);

    expect(
      await screen.findByRole('heading', { level: 1, name: '직무 간 비교' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/유효하지 않은 URL 조건.*기본값으로 복구했습니다/),
    ).toBeInTheDocument();

    // Header role counts and sample skew warning badge
    expect(await screen.findByText('표본 편차 주의')).toBeInTheDocument();
    expect(screen.getByText('40건')).toBeInTheDocument();
    expect(screen.getByText('10건')).toBeInTheDocument();

    // Common & distinct sections both present with expected items
    const techSection = screen
      .getByRole('heading', { level: 2, name: '기술 스택 비교' })
      .closest('section');
    expect(techSection).not.toBeNull();
    expect(within(techSection as HTMLElement).getByText('PostgreSQL')).toBeInTheDocument();
    expect(within(techSection as HTMLElement).getByText('Java')).toBeInTheDocument();
  });
});
