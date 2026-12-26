import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from './App';
import { THEMES } from './data/themes';
import { BACKEND_ALL_DEMAND, MOCK_ROLES_RESPONSE } from './test/fixtures';
import { LocalStorageUserProfileStore } from './utils/userProfileStore';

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

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderApp(initialEntries: string[] = ['/']) {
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

describe('Phase 5B-2a Shell, Hybrid Gating, UserProfileStore & 8-Theme Tokens', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('전역 미달 기능은 메뉴 숨김·직접 진입 시 축적 중 카드·?preview=all 시 미리보기 노출', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/v1/features') return jsonResponse(GATED_FEATURES);
      if (url === '/api/v1/roles') return jsonResponse(MOCK_ROLES_RESPONSE);
      if (url === '/api/v1/roles/BACKEND/demand?requirementType=ALL') {
        return jsonResponse(BACKEND_ALL_DEMAND);
      }
      return jsonResponse({ code: 'NOT_FOUND', message: 'not found' }, 404);
    });

    const { unmount } = renderApp(['/']);
    await screen.findByRole('heading', { level: 1, name: /백엔드/ });
    const nav = screen.getByRole('navigation', { name: '주요 화면 이동' });
    expect(within(nav).getByRole('link', { name: '직무 비교' })).toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: /수요 추이/ })).not.toBeInTheDocument();
    unmount();

    const direct = renderApp(['/trends']);
    expect(
      await screen.findByText(/기술 수요 추이 기능은 데이터 축적 후 자동 공개됩니다/),
    ).toBeInTheDocument();
    expect(screen.getByText('현재 1개월 / 공개 기준 2개월')).toBeInTheDocument();
    direct.unmount();

    renderApp(['/trends?preview=all']);
    expect(
      await screen.findByText(/개발·검증용 미리보기 모드로 보고 있습니다/),
    ).toBeInTheDocument();
    const previewNav = screen.getByRole('navigation', { name: '주요 화면 이동' });
    expect(within(previewNav).getByRole('link', { name: /수요 추이/ })).toBeInTheDocument();
  });

  it('UserProfileStore는 localStorage 예외 시 메모리 폴백으로 무중단 동작한다', () => {
    const store = new LocalStorageUserProfileStore();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceeded');
    });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });

    store.setSelectedRoleCode('FRONTEND');
    expect(store.getSelectedRoleCode()).toBe('FRONTEND');
    expect(store.recordRecentRoleCode('BACKEND')).toEqual(['BACKEND']);
    store.savePersonalProfile({
      targetRoleCode: 'BACKEND',
      ownedSkillIds: [101],
      customSkillLabels: ['CustomSkill'],
    });
    expect(store.getPersonalProfile().ownedSkillIds).toEqual([101]);
  });

  it('UserProfileStore는 setItem만 QuotaExceeded로 실패하고 getItem이 null을 반환해도 메모리 폴백을 유지한다', () => {
    const store = new LocalStorageUserProfileStore();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceeded');
    });
    vi.spyOn(Storage.prototype, 'getItem').mockReturnValue(null);

    store.setSelectedRoleCode('DATA_ENGINEER');
    expect(store.getSelectedRoleCode()).toBe('DATA_ENGINEER');
    expect(store.recordRecentRoleCode('DATA_ENGINEER')).toEqual(['DATA_ENGINEER']);
  });

  it('8개 테마 모두 Phase 5 신규 시맨틱 토큰이 빠짐없이 정의되고 app.css에 하드코딩 색상이 없다', () => {
    const tokensCss = readFileSync(
      resolve(process.cwd(), 'src/styles/tokens.css'),
      'utf8',
    );
    const appCss = readFileSync(
      resolve(process.cwd(), 'src/styles/app.css'),
      'utf8',
    );

    expect(appCss).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(appCss).not.toMatch(/rgba?\(/i);

    const requiredTokens = [
      '--chart-entry:',
      '--chart-experienced:',
      '--chart-connector:',
      '--chart-series-1:',
      '--chart-series-5:',
      '--badge-repeat-bg:',
      '--badge-warning-bg:',
      '--badge-preview-bg:',
    ];

    for (const theme of THEMES) {
      const marker = `[data-theme="${theme.id}"]`;
      const idx = tokensCss.indexOf(marker);
      expect(idx).toBeGreaterThan(-1);
      const nextBlock = tokensCss.indexOf('[data-theme="', idx + marker.length);
      const block =
        nextBlock === -1 ? tokensCss.slice(idx) : tokensCss.slice(idx, nextBlock);
      for (const token of requiredTokens) {
        expect(block, `${theme.id} missing ${token}`).toContain(token);
      }
    }
  });
});
