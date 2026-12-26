import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ExperienceGapResponse } from './api/experienceGapApi';
import { AppRoutes } from './App';
import { JAVA_REQUIRED_EVIDENCE_12, MOCK_ROLES_RESPONSE } from './test/fixtures';

const ENABLED_FEATURES = {
  computedAt: '2026-12-26T00:00:00Z',
  features: {
    trends: { enabled: true, currentCount: 3, requiredCount: 2, reasonCode: 'READY' },
    companies: { enabled: true, currentCount: 2, requiredCount: 1, reasonCode: 'READY' },
    experienceGap: { enabled: true, currentCount: 1, requiredCount: 1, reasonCode: 'READY' },
    roleComparison: { enabled: true, currentCount: 40, requiredCount: 1, reasonCode: 'READY' },
    personalGap: { enabled: true, currentCount: 40, requiredCount: 1, reasonCode: 'READY' },
  },
};

const SPEC_CASE_3_RESPONSE: ExperienceGapResponse = {
  roleCode: 'BACKEND',
  roleName: '백엔드',
  requirementType: 'ALL',
  entryJuniorPostings: 8,
  experiencedPostings: 20,
  unspecifiedExcludedCount: 4,
  minPerGroup: 3,
  sufficientSample: true,
  ruleSummary: {
    entryCommonHighlights: ['Java'],
    experiencedKeyHighlights: ['Kubernetes'],
    summaryText:
      '공통 핵심 역량은 Java이며, 경력직에서는 Kubernetes 요구 비중이 +15%p 이상 크게 높아집니다.',
  },
  items: [
    {
      skillId: 105,
      canonicalName: 'Kubernetes',
      itemType: 'TECH_STACK',
      entryJuniorCount: 1,
      entryJuniorPct: 12.5,
      experiencedCount: 12,
      experiencedPct: 60.0,
      gapPctPoints: 47.5,
      gapTag: 'EXPERIENCED_KEY',
    },
    {
      skillId: 101,
      canonicalName: 'Java',
      itemType: 'TECH_STACK',
      entryJuniorCount: 6,
      entryJuniorPct: 75.0,
      experiencedCount: 16,
      experiencedPct: 80.0,
      gapPctPoints: 5.0,
      gapTag: 'COMMON_CORE',
    },
    {
      skillId: 201,
      canonicalName: '대규모 트래픽 처리',
      itemType: 'COMPETENCY',
      entryJuniorCount: 1,
      entryJuniorPct: 12.5,
      experiencedCount: 10,
      experiencedPct: 50.0,
      gapPctPoints: 37.5,
      gapTag: 'EXPERIENCED_KEY',
    },
  ],
};

const INSUFFICIENT_SAMPLE_RESPONSE: ExperienceGapResponse = {
  roleCode: 'SECURITY',
  roleName: '보안',
  requirementType: 'ALL',
  entryJuniorPostings: 2,
  experiencedPostings: 5,
  unspecifiedExcludedCount: 1,
  minPerGroup: 3,
  sufficientSample: false,
  ruleSummary: {
    entryCommonHighlights: [],
    experiencedKeyHighlights: [],
    summaryText:
      '신입·주니어와 경력 각 3건 이상 표본이 축적되면 연차별 격차 요약을 제공합니다.',
  },
  items: [],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderExperienceGap(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Phase 5D Experience Gap Comparison (INT-017)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('사례 3: 덤벨 차트와 역량 매트릭스 표 전환, 태그·격차·UNSPECIFIED 제외·규칙 요약·근거 드로어를 검증한다', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/v1/features') return jsonResponse(ENABLED_FEATURES);
      if (url === '/api/v1/roles') return jsonResponse(MOCK_ROLES_RESPONSE);
      if (url === '/api/v1/roles/BACKEND/experience-gap?requirementType=ALL') {
        return jsonResponse(SPEC_CASE_3_RESPONSE);
      }
      if (url.startsWith('/api/v1/roles/BACKEND/items/105/evidence')) {
        return jsonResponse({
          ...JAVA_REQUIRED_EVIDENCE_12,
          skillId: 105,
          canonicalName: 'Kubernetes',
          requirementType: 'ALL',
        });
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'not found' }, 404);
    });

    renderExperienceGap('/experience-gap?role=BACKEND');

    expect(
      await screen.findByText(
        '신입·주니어 8건 · 경력 20건 · 경력 미명시 4건(비교 제외)',
      ),
    ).toBeInTheDocument();

    // Deterministic rule summary visually separated
    expect(screen.getByText('규칙 기반 요약')).toBeInTheDocument();
    expect(
      screen.getByText(/공통 핵심 역량은 Java이며, 경력직에서는 Kubernetes/),
    ).toBeInTheDocument();

    // Dumbbell SVG list shows Kubernetes (+47.5%p, 경력 핵심) and Java (+5.0%p, 공통 필수)
    const dumbbellList = screen.getByRole('list', {
      name: '연차별 역량 격차 덤벨 차트',
    });
    expect(within(dumbbellList).getByText('Kubernetes')).toBeInTheDocument();
    expect(within(dumbbellList).getByText('+47.5%p')).toBeInTheDocument();
    expect(within(dumbbellList).getAllByText('경력 핵심').length).toBeGreaterThanOrEqual(1);
    expect(within(dumbbellList).getByText('Java')).toBeInTheDocument();
    expect(within(dumbbellList).getByText('공통 필수')).toBeInTheDocument();
    expect(
      within(dumbbellList).getByRole('img', {
        name: 'Kubernetes 신입·주니어 12.5%, 경력 60%',
      }),
    ).toBeInTheDocument();

    // Category filter: 직무 역량 only
    await user.click(screen.getByRole('button', { name: '직무 역량' }));
    expect(within(dumbbellList).getByText('대규모 트래픽 처리')).toBeInTheDocument();
    expect(within(dumbbellList).queryByText('Java')).not.toBeInTheDocument();

    // Restore to 전체 and switch to Matrix table
    await user.click(
      within(screen.getByRole('group', { name: '항목 유형 필터' })).getByRole(
        'button',
        { name: '전체' },
      ),
    );
    await user.click(screen.getByRole('button', { name: '역량 매트릭스 표' }));

    const table = screen.getByRole('table');
    expect(within(table).getByText('Kubernetes')).toBeInTheDocument();
    expect(within(table).getByText('+47.5%p')).toBeInTheDocument();
    expect(within(table).getByText('Java')).toBeInTheDocument();
    expect(within(table).getByText('공통 필수')).toBeInTheDocument();

    // Clicking item opens EvidenceDrawer
    await user.click(within(table).getByRole('button', { name: 'Kubernetes' }));
    expect(
      await screen.findByText(/근거 공고 12건/),
    ).toBeInTheDocument();
    expect(
      fetchSpy.mock.calls.some(([arg]) =>
        String(arg).includes('/api/v1/roles/BACKEND/items/105/evidence'),
      ),
    ).toBe(true);
  });

  it('한쪽 표본이 3건 미만이면 %p 격차를 숨기고 표본 부족 안내를 표시한다', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/v1/features') return jsonResponse(ENABLED_FEATURES);
      if (url === '/api/v1/roles') return jsonResponse(MOCK_ROLES_RESPONSE);
      if (url === '/api/v1/roles/SECURITY/experience-gap?requirementType=ALL') {
        return jsonResponse(INSUFFICIENT_SAMPLE_RESPONSE);
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'not found' }, 404);
    });

    renderExperienceGap('/experience-gap?role=SECURITY');

    expect(
      await screen.findByText('신입·주니어 또는 경력 표본이 3건 미만입니다'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('신입·주니어 2건 · 경력 5건 · 경력 미명시 1건(비교 제외)'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('list', { name: '연차별 역량 격차 덤벨 차트' }),
    ).not.toBeInTheDocument();
  });

  it('유효하지 않은 URL 쿼리는 오류 없이 기본값으로 복구하고 안내 배너를 표시한다', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/v1/features') return jsonResponse(ENABLED_FEATURES);
      if (url === '/api/v1/roles') return jsonResponse(MOCK_ROLES_RESPONSE);
      if (url === '/api/v1/roles/BACKEND/experience-gap?requirementType=ALL') {
        return jsonResponse(SPEC_CASE_3_RESPONSE);
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'not found' }, 404);
    });

    renderExperienceGap('/experience-gap?role=INVALID&type=NOPE&view=BAD');

    expect(
      await screen.findByText(/유효하지 않은 URL 조건.*기본값으로 복구했습니다/),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(
        '신입·주니어 8건 · 경력 20건 · 경력 미명시 4건(비교 제외)',
      ),
    ).toBeInTheDocument();
  });

  it('src/styles/phase5d.css에는 하드코딩 hex 또는 rgb/rgba 색상이 0건이다', () => {
    const phase5dCss = readFileSync(
      resolve(process.cwd(), 'src/styles/phase5d.css'),
      'utf8',
    );
    expect(phase5dCss).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(phase5dCss).not.toMatch(/rgba?\(/i);
  });
});
