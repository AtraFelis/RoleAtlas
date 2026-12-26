import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from './App';
import {
  BACKEND_ALL_DEMAND,
  FRONTEND_ALL_DEMAND,
  MOCK_ROLES_RESPONSE,
} from './test/fixtures';

const BACKEND_ENTRY_DEMAND = {
  ...BACKEND_ALL_DEMAND,
  appliedSeniority: 'ENTRY_INTERN' as const,
  totalPostings: 3,
  excludedUnspecifiedCount: 8,
  lowSampleWarning: true,
  originalTitles: ['신입 백엔드 개발자'],
  techStacks: [
    {
      skillId: 101,
      canonicalName: 'Java',
      postingCount: 3,
      percentage: 100.0,
      requiredCount: 3,
      preferredCount: 0,
    },
  ],
  competencies: [],
};

const FRONTEND_ENTRY_DEMAND = {
  ...FRONTEND_ALL_DEMAND,
  appliedSeniority: 'ENTRY_INTERN' as const,
  totalPostings: 0,
  excludedUnspecifiedCount: 4,
  lowSampleWarning: false,
  originalTitles: [],
  techStacks: [],
  competencies: [],
};

const GATED_FEATURES_RESPONSE = {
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

const CATALOG_RESPONSE = {
  skills: [
    {
      skillId: 101,
      canonicalName: 'Java',
      itemType: 'TECH_STACK',
      aliases: ['java', 'jdk', 'java 17'],
    },
    {
      skillId: 102,
      canonicalName: 'PostgreSQL',
      itemType: 'TECH_STACK',
      aliases: ['postgres', 'postgresql', 'pg'],
    },
    {
      skillId: 201,
      canonicalName: '대규모 트래픽 처리',
      itemType: 'COMPETENCY',
      aliases: ['트래픽', '대용량'],
    },
  ],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function installPhase5Mock() {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (url === '/api/v1/features') return jsonResponse(GATED_FEATURES_RESPONSE);
    if (url === '/api/v1/skills/catalog') return jsonResponse(CATALOG_RESPONSE);
    if (url === '/api/v1/roles') return jsonResponse(MOCK_ROLES_RESPONSE);
    if (url === '/api/v1/roles/BACKEND/demand?requirementType=ALL') {
      return jsonResponse(BACKEND_ALL_DEMAND);
    }
    if (
      url ===
      '/api/v1/roles/BACKEND/demand?requirementType=ALL&seniority=ENTRY_INTERN'
    ) {
      return jsonResponse(BACKEND_ENTRY_DEMAND);
    }
    if (
      url ===
      '/api/v1/roles/FRONTEND/demand?requirementType=ALL&seniority=ENTRY_INTERN'
    ) {
      return jsonResponse(FRONTEND_ENTRY_DEMAND);
    }
    if (url === '/api/v1/roles/FRONTEND/demand?requirementType=ALL') {
      return jsonResponse(FRONTEND_ALL_DEMAND);
    }
    return jsonResponse({ code: 'NOT_FOUND', message: 'not found' }, 404);
  });
}

function renderApp(initialEntries: string[] = ['/']) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, retryDelay: 0 },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Phase 5B — Filtering, URL Sync, Navigation, Keyword Table & Hybrid Gating', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('경력 필터 적용 시 UNSPECIFIED 제외 건수·소표본 배지가 표시되고, 직무 전환 시 seniority가 유지된다', async () => {
    installPhase5Mock();
    const user = userEvent.setup();
    renderApp(['/']);

    await screen.findByRole('heading', { level: 1, name: /백엔드/ });

    const seniorityGroup = screen.getByRole('group', { name: '경력 구분 필터' });
    await user.click(within(seniorityGroup).getByRole('button', { name: '신입·인턴' }));

    expect(await screen.findByText('경력 미명시 8건 제외')).toBeInTheDocument();
    expect(
      screen.getByText('소표본 주의 (현재 3건 · 권장 5건 이상)'),
    ).toBeInTheDocument();

    // Switching role preserves seniority=ENTRY_INTERN (FRONTEND has 0 ENTRY_INTERN postings)
    const roleNav = screen.getByRole('navigation', { name: 'IT 직무 선택' });
    await user.click(within(roleNav).getByRole('button', { name: /프런트엔드/ }));

    expect(await screen.findByText('경력 미명시 4건 제외')).toBeInTheDocument();
    expect(screen.getAllByText('아직 집계된 공고가 없습니다').length).toBeGreaterThanOrEqual(1);

    // Reset filters returns to ALL
    await user.click(screen.getAllByRole('button', { name: '필터 초기화' })[0]);
    expect(
      await screen.findByRole('button', { name: /React 18건 75%/ }),
    ).toBeInTheDocument();
  });

  it('무효한 URL 쿼리는 오류 화면 대신 기본값으로 안전 복구되고 안내 배너를 띄운다', async () => {
    installPhase5Mock();
    renderApp(['/roles/BACKEND?seniority=FOO&type=BAD']);

    expect(
      await screen.findByRole('heading', { level: 1, name: /백엔드/ }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/유효하지 않은 URL 조건.*기본값으로 복구했습니다/),
    ).toBeInTheDocument();
  });

  it('직군 검색 콤보박스·최근 본 직무 칩 및 키워드 표 별칭 검색·필수 중심 필터가 동작한다', async () => {
    installPhase5Mock();
    const user = userEvent.setup();
    renderApp(['/']);

    await screen.findByRole('heading', { level: 1, name: /백엔드/ });

    // Search combobox for '프론트' -> Enter navigates to FRONTEND while keeping fixed 10-role tab order
    const combobox = screen.getByRole('combobox');
    await user.click(combobox);
    await user.type(combobox, '프론트');
    await user.keyboard('{Enter}');

    expect(
      await screen.findByRole('heading', { level: 1, name: /프런트엔드/ }),
    ).toBeInTheDocument();

    // Recent roles strip appears after visiting 2 roles
    const recentContainer = screen.getByLabelText('최근 본 직무');
    expect(within(recentContainer).getByRole('button', { name: '프런트엔드' })).toBeInTheDocument();
    expect(within(recentContainer).getByRole('button', { name: '백엔드' })).toBeInTheDocument();

    // Switch back to BACKEND and test keyword table alias search ('pg' -> PostgreSQL)
    await user.click(within(recentContainer).getByRole('button', { name: '백엔드' }));
    await screen.findByRole('heading', { level: 1, name: /백엔드/ });

    const tableSearch = screen.getByPlaceholderText(/키워드·별칭 검색/);
    await user.type(tableSearch, 'pg');

    const table = screen.getByRole('table');
    await waitFor(() => {
      expect(within(table).getByText('PostgreSQL')).toBeInTheDocument();
      expect(within(table).queryByText('Java')).not.toBeInTheDocument();
    });
  });
});
