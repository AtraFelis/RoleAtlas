import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from './App';
import { MOCK_ROLES_RESPONSE } from './test/fixtures';

const GATED_FEATURES = {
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
    { skillId: 301, canonicalName: 'Go', itemType: 'TECH_STACK', aliases: ['go', 'golang'] },
    { skillId: 101, canonicalName: 'Java', itemType: 'TECH_STACK', aliases: ['java'] },
    { skillId: 102, canonicalName: 'Redis', itemType: 'TECH_STACK', aliases: ['redis'] },
    { skillId: 103, canonicalName: 'GraphQL', itemType: 'TECH_STACK', aliases: ['graphql'] },
  ],
};

const TRENDS_MONTH_RESPONSE = {
  roleCode: 'BACKEND',
  roleName: '백엔드',
  granularity: 'MONTH',
  requirementType: 'ALL',
  windowMonths: 12,
  validBucketCount: 3,
  sufficientData: true,
  buckets: [
    { bucketKey: '2026-01', totalPostings: 10, lowSample: false },
    { bucketKey: '2026-02', totalPostings: 0, lowSample: false },
    { bucketKey: '2026-03', totalPostings: 3, lowSample: true },
    { bucketKey: '2026-04', totalPostings: 10, lowSample: false },
  ],
  series: [
    {
      skillId: 301,
      canonicalName: 'Go',
      itemType: 'TECH_STACK',
      points: [
        { bucketKey: '2026-01', postingCount: 2, percentage: 20.0, deltaPctPoints: null },
        { bucketKey: '2026-02', postingCount: 0, percentage: null, deltaPctPoints: null },
        { bucketKey: '2026-03', postingCount: 1, percentage: 33.33, deltaPctPoints: 13.33 },
        { bucketKey: '2026-04', postingCount: 0, percentage: 0.0, deltaPctPoints: -33.33 },
      ],
    },
  ],
};

const TRENDS_QUARTER_RESPONSE = {
  roleCode: 'BACKEND',
  roleName: '백엔드',
  granularity: 'QUARTER',
  requirementType: 'ALL',
  windowMonths: 24,
  validBucketCount: 2,
  sufficientData: true,
  buckets: [
    { bucketKey: '2026-Q1', totalPostings: 13, lowSample: false },
    { bucketKey: '2026-Q2', totalPostings: 10, lowSample: false },
  ],
  series: [
    {
      skillId: 301,
      canonicalName: 'Go',
      itemType: 'TECH_STACK',
      points: [
        { bucketKey: '2026-Q1', postingCount: 3, percentage: 23.08, deltaPctPoints: null },
        { bucketKey: '2026-Q2', postingCount: 0, percentage: 0.0, deltaPctPoints: -23.08 },
      ],
    },
  ],
};

const GO_JAN_EVIDENCE = {
  roleCode: 'BACKEND',
  skillId: 301,
  canonicalName: 'Go',
  requirementType: 'ALL',
  totalCount: 2,
  page: 0,
  size: 20,
  items: [
    {
      postingId: 5001,
      companyName: 'TrendCo',
      originalTitle: 'Backend Go Engineer 1',
      requirementTypes: ['REQUIRED'],
      originalSpellings: ['Go'],
      sourceLinks: [
        { atsType: 'GREENHOUSE', url: 'https://boards.greenhouse.io/trend/1', active: true },
      ],
      status: 'OPEN',
      evidenceSnippets: [],
    },
    {
      postingId: 5002,
      companyName: 'TrendCo',
      originalTitle: 'Backend Go Engineer 2',
      requirementTypes: ['REQUIRED'],
      originalSpellings: ['Golang'],
      sourceLinks: [
        { atsType: 'GREENHOUSE', url: 'https://boards.greenhouse.io/trend/2', active: true },
      ],
      status: 'OPEN',
      evidenceSnippets: [],
    },
  ],
};

const COMPANIES_LIST_RESPONSE = {
  windowMonths: 12,
  windowStart: '2025-12-20T03:00:00Z',
  windowEnd: '2026-12-20T03:00:00Z',
  companies: [
    {
      companyName: 'Company A',
      totalPostings: 3,
      roleCounts: [{ roleCode: 'BACKEND', roleName: '백엔드', postingCount: 3 }],
      firstSeenMonth: '2026-10',
      lastSeenMonth: '2026-12',
    },
    {
      companyName: 'Company B',
      totalPostings: 2,
      roleCounts: [
        { roleCode: 'BACKEND', roleName: '백엔드', postingCount: 1 },
        { roleCode: 'FRONTEND', roleName: '프런트엔드', postingCount: 1 },
      ],
      firstSeenMonth: '2026-12',
      lastSeenMonth: '2026-12',
    },
  ],
};

const COMPANY_A_ANALYSIS = {
  companyName: 'Company A',
  roleCode: 'ALL',
  roleName: '전체 IT 직무',
  requirementType: 'ALL',
  windowMonths: 12,
  windowStart: '2025-12-20T03:00:00Z',
  windowEnd: '2026-12-20T03:00:00Z',
  totalPostings: 3,
  distinctMonths: 2,
  lowSampleWarning: false,
  availableRoles: [{ roleCode: 'BACKEND', roleName: '백엔드', postingCount: 3 }],
  techStacks: [
    {
      skillId: 101,
      canonicalName: 'Java',
      postingCount: 2,
      percentage: 66.67,
      requiredCount: 2,
      preferredCount: 0,
      repeatBasis: 'MULTI_MONTH',
      activeMonths: ['2026-10', '2026-12'],
    },
    {
      skillId: 102,
      canonicalName: 'Redis',
      postingCount: 2,
      percentage: 66.67,
      requiredCount: 2,
      preferredCount: 0,
      repeatBasis: 'MULTI_POSTING',
      activeMonths: ['2026-12'],
    },
    {
      skillId: 103,
      canonicalName: 'GraphQL',
      postingCount: 1,
      percentage: 33.33,
      requiredCount: 0,
      preferredCount: 1,
      repeatBasis: 'NONE',
      activeMonths: ['2026-12'],
    },
  ],
  competencies: [],
};

const COMPANY_B_ANALYSIS = {
  companyName: 'Company B',
  roleCode: 'ALL',
  roleName: '전체 IT 직무',
  requirementType: 'ALL',
  windowMonths: 12,
  windowStart: '2025-12-20T03:00:00Z',
  windowEnd: '2026-12-20T03:00:00Z',
  totalPostings: 2,
  distinctMonths: 1,
  lowSampleWarning: true,
  availableRoles: [
    { roleCode: 'BACKEND', roleName: '백엔드', postingCount: 1 },
    { roleCode: 'FRONTEND', roleName: '프런트엔드', postingCount: 1 },
  ],
  techStacks: [
    {
      skillId: 101,
      canonicalName: 'Java',
      postingCount: 1,
      percentage: 50.0,
      requiredCount: 1,
      preferredCount: 0,
      repeatBasis: 'NONE',
      activeMonths: ['2026-12'],
    },
  ],
  competencies: [],
};

const COMPANY_A_JAVA_EVIDENCE = {
  roleCode: 'ALL',
  skillId: 101,
  canonicalName: 'Java',
  requirementType: 'ALL',
  totalCount: 2,
  page: 0,
  size: 20,
  items: [
    {
      postingId: 6002,
      companyName: 'Company A',
      originalTitle: 'Backend Dec 1',
      requirementTypes: ['REQUIRED'],
      originalSpellings: ['Java 21'],
      sourceLinks: [
        { atsType: 'GREENHOUSE', url: 'https://boards.greenhouse.io/a/dec1', active: true },
      ],
      status: 'OPEN',
      evidenceSnippets: [],
    },
    {
      postingId: 6001,
      companyName: 'Company A',
      originalTitle: 'Backend Oct',
      requirementTypes: ['REQUIRED'],
      originalSpellings: ['Java 17'],
      sourceLinks: [
        { atsType: 'GREENHOUSE', url: 'https://boards.greenhouse.io/a/oct', active: true },
      ],
      status: 'OPEN',
      evidenceSnippets: [],
    },
  ],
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

describe('Phase 5F — Demand Trends (/trends) & Company Analysis (/companies)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('사례 2·3 (/trends?preview=all): 0건(공고 없음) vs 0.0% vs 소표본 구분 및 기간 버킷 근거 드로어 1:1 연동', async () => {
    const requestedUrls: string[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      requestedUrls.push(url);
      if (url === '/api/v1/features') return jsonResponse(GATED_FEATURES);
      if (url === '/api/v1/roles') return jsonResponse(MOCK_ROLES_RESPONSE);
      if (url === '/api/v1/skills/catalog') return jsonResponse(CATALOG_RESPONSE);
      if (url.startsWith('/api/v1/roles/BACKEND/trends?granularity=MONTH')) {
        return jsonResponse(TRENDS_MONTH_RESPONSE);
      }
      if (url.startsWith('/api/v1/roles/BACKEND/trends?granularity=QUARTER')) {
        return jsonResponse(TRENDS_QUARTER_RESPONSE);
      }
      if (
        url.startsWith('/api/v1/roles/BACKEND/items/301/evidence') &&
        url.includes('periodBucket=2026-01')
      ) {
        return jsonResponse(GO_JAN_EVIDENCE);
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'not found' }, 404);
    });

    const user = userEvent.setup();
    const { container } = renderApp(['/trends?preview=all']);

    expect(
      await screen.findByRole('heading', { level: 1, name: '기술 수요 추이' }),
    ).toBeInTheDocument();

    const table = await screen.findByRole('table');
    const febRow = within(table).getByText('2026-02').closest('tr')!;
    expect(within(febRow).getByText('0건')).toBeInTheDocument();
    expect(within(febRow).getByText('공고 없음')).toBeInTheDocument();

    const marRow = within(table).getByText('2026-03').closest('tr')!;
    expect(within(marRow).getByText('소표본')).toBeInTheDocument();
    expect(within(marRow).getByText('33.3%')).toBeInTheDocument();
    expect(within(marRow).getByText(/1\/3건 · \+13\.3%p/)).toBeInTheDocument();

    const aprRow = within(table).getByText('2026-04').closest('tr')!;
    expect(within(aprRow).getByText('0.0%')).toBeInTheDocument();
    expect(within(aprRow).getByText(/0\/10건 · -33\.3%p/)).toBeInTheDocument();

    // SVG breaks path across 2026-02 (null) and dashes segment touching lowSample 2026-03
    const paths = container.querySelectorAll('path.p5f-series-path');
    expect(paths).toHaveLength(1);
    expect(paths[0].getAttribute('data-dashed')).toBe('true');

    // Click 2026-01 Go 2건 cell -> EvidenceDrawer opens with periodBucket=2026-01
    await user.click(
      screen.getByRole('button', { name: '2026-01 Go 2건 근거 보기' }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText('근거 공고 2건 (중복 통합 기준 1:1 일치)'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('Backend Go Engineer 1')).toBeInTheDocument();
    expect(
      requestedUrls.some(
        (u) =>
          u.includes('/api/v1/roles/BACKEND/items/301/evidence') &&
          u.includes('periodBucket=2026-01'),
      ),
    ).toBe(true);

    // Close drawer and switch to QUARTER granularity
    await user.click(
      within(dialog).getByRole('button', { name: '근거 패널 닫기' }),
    );
    await user.click(
      screen.getByRole('button', { name: '분기별 (최근 8분기)' }),
    );
    expect(await within(screen.getByRole('table')).findByText('2026-Q1')).toBeInTheDocument();
  });

  it('사례 4·5 (/companies?preview=all): 시기 반복 vs 다건 반복 배지, 소표본 주의 배지, 기업 근거 드로어 연동', async () => {
    const requestedUrls: string[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      requestedUrls.push(url);
      if (url === '/api/v1/features') return jsonResponse(GATED_FEATURES);
      if (url === '/api/v1/roles') return jsonResponse(MOCK_ROLES_RESPONSE);
      if (url === '/api/v1/companies') return jsonResponse(COMPANIES_LIST_RESPONSE);
      if (url.includes('/api/v1/companies/analysis') && url.includes('companyName=Company+A')) {
        return jsonResponse(COMPANY_A_ANALYSIS);
      }
      if (url.includes('/api/v1/companies/analysis') && url.includes('companyName=Company+B')) {
        return jsonResponse(COMPANY_B_ANALYSIS);
      }
      if (
        url.startsWith('/api/v1/roles/ALL/items/101/evidence') &&
        url.includes('companyName=Company+A')
      ) {
        return jsonResponse(COMPANY_A_JAVA_EVIDENCE);
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'not found' }, 404);
    });

    const user = userEvent.setup();
    renderApp(['/companies?preview=all']);

    expect(
      await screen.findByRole('heading', { level: 1, name: '기업별 역량 분석' }),
    ).toBeInTheDocument();
    expect(screen.getByText('집계 기간: 최근 12개월')).toBeInTheDocument();

    // Company A selected by default: Java = 시기 반복, Redis = 다건 반복, GraphQL = no repeat badge
    const techSection = await screen.findByRole('region', { name: '기술 스택' });
    const javaBtn = within(techSection).getByRole('button', { name: /Java/ });
    expect(within(javaBtn).getByText('시기 반복')).toBeInTheDocument();
    expect(within(javaBtn).getByText(/2026-10, 2026-12/)).toBeInTheDocument();

    const redisBtn = within(techSection).getByRole('button', { name: /Redis/ });
    expect(within(redisBtn).getByText('다건 반복')).toBeInTheDocument();

    const gqlBtn = within(techSection).getByRole('button', { name: /GraphQL/ });
    expect(within(gqlBtn).queryByText('시기 반복')).not.toBeInTheDocument();
    expect(within(gqlBtn).queryByText('다건 반복')).not.toBeInTheDocument();

    // Click Java -> opens EvidenceDrawer with companyName=Company A (latest-first)
    await user.click(javaBtn);
    const dialog = await screen.findByRole('dialog');
    const items = within(dialog).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByText('Backend Dec 1')).toBeInTheDocument();
    expect(within(items[1]).getByText('Backend Oct')).toBeInTheDocument();
    expect(
      requestedUrls.some(
        (u) =>
          u.includes('/api/v1/roles/ALL/items/101/evidence') &&
          u.includes('companyName=Company+A'),
      ),
    ).toBe(true);

    await user.click(
      within(dialog).getByRole('button', { name: '근거 패널 닫기' }),
    );

    // Select Company B (2 postings) -> shows low-sample warning badge while keeping ratios visible
    await user.click(screen.getByRole('button', { name: /Company B/ }));
    expect(
      await screen.findByText('소표본 주의 (현재 2건 · 권장 3건 이상)'),
    ).toBeInTheDocument();
    expect(screen.getByText('1건 (50.0%)')).toBeInTheDocument();
  });

  it('phase5f.css에는 하드코딩된 hex 또는 rgb/rgba 색상이 0건이다', () => {
    const css = readFileSync(
      resolve(process.cwd(), 'src/styles/phase5f.css'),
      'utf8',
    );
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/rgba?\(/i);
  });
});
