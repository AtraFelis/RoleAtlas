import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from './App';
import { SELECTED_ROLE_STORAGE_KEY } from './utils/storage';
import {
  BACKEND_ALL_DEMAND,
  BACKEND_PREFERRED_DEMAND,
  BACKEND_REQUIRED_DEMAND,
  FRONTEND_ALL_DEMAND,
  JAVA_REQUIRED_EVIDENCE_12,
  MOCK_ROLES_RESPONSE,
  QA_EMPTY_DEMAND,
  STATUS_MIXED_EVIDENCE_3,
} from './test/fixtures';

const DEFAULT_FEATURES_RESPONSE = {
  computedAt: '2026-12-23T06:00:00Z',
  features: {
    trends: { enabled: false, currentCount: 1, requiredCount: 2, reasonCode: 'INSUFFICIENT_MONTHS' },
    companies: { enabled: false, currentCount: 0, requiredCount: 1, reasonCode: 'INSUFFICIENT_COMPANIES' },
    experienceGap: { enabled: false, currentCount: 0, requiredCount: 1, reasonCode: 'INSUFFICIENT_SENIORITY_SAMPLE' },
    roleComparison: { enabled: true, currentCount: 40, requiredCount: 1, reasonCode: 'READY' },
    personalGap: { enabled: true, currentCount: 40, requiredCount: 1, reasonCode: 'READY' },
  },
};

const DEFAULT_CATALOG_RESPONSE = {
  skills: [
    { skillId: 101, canonicalName: 'Java', itemType: 'TECH_STACK', aliases: ['java', 'jdk', 'java 17'] },
    { skillId: 102, canonicalName: 'PostgreSQL', itemType: 'TECH_STACK', aliases: ['postgres', 'postgresql', 'pg'] },
    { skillId: 201, canonicalName: '대규모 트래픽 처리', itemType: 'COMPETENCY', aliases: ['트래픽', '대용량'] },
  ],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function installDefaultFetchMock() {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : input.toString();

    if (url === '/api/v1/features') {
      return jsonResponse(DEFAULT_FEATURES_RESPONSE);
    }
    if (url === '/api/v1/skills/catalog') {
      return jsonResponse(DEFAULT_CATALOG_RESPONSE);
    }
    if (url === '/api/v1/roles') {
      return jsonResponse(MOCK_ROLES_RESPONSE);
    }
    if (url === '/api/v1/roles/BACKEND/demand?requirementType=ALL') {
      return jsonResponse(BACKEND_ALL_DEMAND);
    }
    if (url === '/api/v1/roles/BACKEND/demand?requirementType=REQUIRED') {
      return jsonResponse(BACKEND_REQUIRED_DEMAND);
    }
    if (url === '/api/v1/roles/BACKEND/demand?requirementType=PREFERRED') {
      return jsonResponse(BACKEND_PREFERRED_DEMAND);
    }
    if (url === '/api/v1/roles/FRONTEND/demand?requirementType=ALL') {
      return jsonResponse(FRONTEND_ALL_DEMAND);
    }
    if (url === '/api/v1/roles/QA_TEST/demand?requirementType=ALL') {
      return jsonResponse(QA_EMPTY_DEMAND);
    }
    if (
      url.startsWith(
        '/api/v1/roles/BACKEND/items/101/evidence?requirementType=REQUIRED',
      )
    ) {
      return jsonResponse(JAVA_REQUIRED_EVIDENCE_12);
    }
    if (
      url.startsWith(
        '/api/v1/roles/BACKEND/items/102/evidence?requirementType=ALL',
      )
    ) {
      return jsonResponse(STATUS_MIXED_EVIDENCE_3);
    }
    return jsonResponse(
      {
        code: 'NOT_FOUND',
        message: '찾을 수 없습니다.',
        status: 404,
        timestamp: '2026-12-23T06:00:00Z',
      },
      404,
    );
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

describe('RoleAtlas MVP Dashboard', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('사례 1: 첫 방문 시 로그인 없이 대표 직무 순위와 전체 직무 목록을 바로 표시한다', async () => {
    installDefaultFetchMock();
    renderApp(['/']);

    expect(
      await screen.findByRole('heading', { level: 1, name: /백엔드/ }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole('button', { name: /Java 16건 40%/ }),
    ).toBeInTheDocument();

    const roleNav = screen.getByRole('navigation', { name: 'IT 직무 선택' });
    expect(within(roleNav).getByRole('button', { name: /프런트엔드/ })).toBeInTheDocument();
    expect(within(roleNav).getByRole('button', { name: /기타·미분류/ })).toBeInTheDocument();
  });

  it('사례 2: 직무 변경 후 재방문 시 localStorage에서 복원하고, 무효/비활성 저장소는 대표 직무로 폴백한다', async () => {
    installDefaultFetchMock();
    const user = userEvent.setup();
    const first = renderApp(['/']);

    await screen.findByRole('heading', { level: 1, name: /백엔드/ });
    const roleNav = screen.getByRole('navigation', { name: 'IT 직무 선택' });
    await user.click(within(roleNav).getByRole('button', { name: /프런트엔드/ }));

    expect(
      await screen.findByRole('heading', { level: 1, name: /프런트엔드/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /React 18건 75%/ })).toBeInTheDocument();
    expect(window.localStorage.getItem(SELECTED_ROLE_STORAGE_KEY)).toBe('FRONTEND');

    first.unmount();

    const second = renderApp(['/']);
    expect(
      await screen.findByRole('heading', { level: 1, name: /프런트엔드/ }),
    ).toBeInTheDocument();

    second.unmount();

    // Invalid stored role falls back to defaultRoleCode (BACKEND).
    window.localStorage.setItem(SELECTED_ROLE_STORAGE_KEY, 'UNKNOWN_ROLE');
    renderApp(['/']);
    expect(
      await screen.findByRole('heading', { level: 1, name: /백엔드/ }),
    ).toBeInTheDocument();
  });

  it('사례 3: 전체·필수·우대 전환 시 수치가 바뀌고 표본 구성과 갱신 시점이 항상 보인다', async () => {
    installDefaultFetchMock();
    const user = userEvent.setup();
    renderApp(['/']);

    await screen.findByRole('heading', { level: 1, name: /백엔드/ });

    // Transparent metadata stays visible across tabs.
    expect(screen.getByText(/표본 출처: 공개 ATS 테크 기업 표본/)).toBeInTheDocument();
    const kpiSection = screen.getByRole('region', { name: '표본 구성 요약 지표' });
    expect(within(kpiSection).getByText('25%')).toBeInTheDocument();
    expect(screen.getAllByText(/마지막 수집 완료:/).length).toBeGreaterThanOrEqual(1);

    const reqGroup = screen.getByRole('group', { name: '요구 구분 필터' });
    await user.click(within(reqGroup).getByRole('button', { name: '필수' }));
    expect(
      await screen.findByRole('button', { name: /Java 12건 30%/ }),
    ).toBeInTheDocument();
    expect(screen.getByText(/표본 출처: 공개 ATS 테크 기업 표본/)).toBeInTheDocument();

    await user.click(
      within(screen.getByRole('group', { name: '요구 구분 필터' })).getByRole(
        'button',
        { name: '우대' },
      ),
    );
    expect(
      await screen.findByRole('button', { name: /PostgreSQL 4건 10%/ }),
    ).toBeInTheDocument();
    // Preferred competency count is 0 while totalPostings is 40 -> distinct empty state.
    expect(
      screen.getByText('우대 조건에 해당하는 요구 공고 0건'),
    ).toBeInTheDocument();
  });

  it('사례 4: Java 필수(12건) 차트 클릭 → 상세 표 행 펼침 → 근거 공고 보기 클릭 시 12건이 1:1 표시된다', async () => {
    installDefaultFetchMock();
    const user = userEvent.setup();
    renderApp(['/']);

    await screen.findByRole('heading', { level: 1, name: /백엔드/ });
    const reqGroup = screen.getByRole('group', { name: '요구 구분 필터' });
    await user.click(within(reqGroup).getByRole('button', { name: '필수' }));
    await user.click(
      await screen.findByRole('button', { name: /Java 12건 30%/ }),
    );
    await user.click(
      await screen.findByRole('button', { name: '근거 공고 12건 보기' }),
    );

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('근거 공고 12건 (중복 통합 기준 1:1 일치)')).toBeInTheDocument();

    const items = within(dialog).getAllByRole('listitem');
    expect(items).toHaveLength(12);

    const first = items[0];
    expect(within(first).getByText('테크기업 1')).toBeInTheDocument();
    expect(within(first).getByText('Backend Engineer 1')).toBeInTheDocument();
    expect(within(first).getByText('필수')).toBeInTheDocument();
    expect(within(first).getByText('Java 17')).toBeInTheDocument();
    expect(within(first).getByRole('link', { name: /Greenhouse 원문/ })).toBeInTheDocument();
    expect(within(first).getByRole('link', { name: /Lever 원문/ })).toBeInTheDocument();
    expect(
      within(first).getByText(/미확인 출처 정책에 따라 원문 문장은 저장하지 않고/),
    ).toBeInTheDocument();
  });

  it('사례 5: 마감·원문 확인 불가 공고도 목록에 유지되며 상태 배지와 허용 문구만 표시한다', async () => {
    installDefaultFetchMock();
    const user = userEvent.setup();
    renderApp(['/']);

    await screen.findByRole('heading', { level: 1, name: /백엔드/ });
    await user.click(screen.getByRole('button', { name: /PostgreSQL 10건 25%/ }));
    await user.click(
      await screen.findByRole('button', { name: '근거 공고 10건 보기' }),
    );

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(3);
    expect(within(dialog).getByText('마감됨')).toBeInTheDocument();
    expect(within(dialog).getByText('원문 확인 불가')).toBeInTheDocument();
    expect(within(dialog).getByText('알파랩스')).toBeInTheDocument();
    expect(within(dialog).getByText('베타시스템')).toBeInTheDocument();
    expect(within(dialog).getByText('감마테크')).toBeInTheDocument();
    expect(
      within(dialog).getByText('허용 출처에서 수집한 근거 문장 예시'),
    ).toBeInTheDocument();
  });

  it('사례 6: 공고 0건 직무는 빈 상태 안내를 표시하고 비율(%)을 숨긴다', async () => {
    installDefaultFetchMock();
    const user = userEvent.setup();
    renderApp(['/']);

    await screen.findByRole('heading', { level: 1, name: /백엔드/ });
    const roleNav = screen.getByRole('navigation', { name: 'IT 직무 선택' });
    await user.click(within(roleNav).getByRole('button', { name: /QA·테스트/ }));

    expect(
      await screen.findByRole('heading', { level: 1, name: /QA·테스트/ }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText('아직 집계된 공고가 없습니다'),
    ).toHaveLength(2);
    expect(screen.queryByText(/%/)).not.toBeInTheDocument();
  });

  it('잘못된 URL 직무 코드는 오류 안내와 대표 직무 복귀 버튼을 표시한다', async () => {
    installDefaultFetchMock();
    const user = userEvent.setup();
    renderApp(['/roles/NOT_REAL']);

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: '존재하지 않는 직무 코드입니다',
      }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '대표 직무로 돌아가기' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: /백엔드/ }),
    ).toBeInTheDocument();
  });

  it('API 오류 시 재시도 버튼으로 복구한다', async () => {
    let rolesFailRemaining = 2;
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url === '/api/v1/features') {
          return jsonResponse(DEFAULT_FEATURES_RESPONSE);
        }
        if (url === '/api/v1/skills/catalog') {
          return jsonResponse(DEFAULT_CATALOG_RESPONSE);
        }
        if (url === '/api/v1/roles') {
          if (rolesFailRemaining > 0) {
            rolesFailRemaining -= 1;
            return jsonResponse({ message: '일시 오류' }, 500);
          }
          return jsonResponse(MOCK_ROLES_RESPONSE);
        }
        if (url === '/api/v1/roles/BACKEND/demand?requirementType=ALL') {
          return jsonResponse(BACKEND_ALL_DEMAND);
        }
        return jsonResponse({ message: 'not found' }, 404);
      });

    const user = userEvent.setup();
    renderApp(['/']);

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: '직무 목록을 불러오지 못했습니다',
      }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '다시 시도' }));
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 1, name: /백엔드/ }),
      ).toBeInTheDocument();
    });
    expect(fetchSpy).toHaveBeenCalled();
  });

  it('다른 근거 항목으로 전환할 때 이전 항목의 근거 공고를 재사용하지 않는다', async () => {
    let resolvePostgres!: (value: Response) => void;
    const pendingPostgres = new Promise<Response>((resolve) => {
      resolvePostgres = resolve;
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/v1/features') {
        return jsonResponse(DEFAULT_FEATURES_RESPONSE);
      }
      if (url === '/api/v1/skills/catalog') {
        return jsonResponse(DEFAULT_CATALOG_RESPONSE);
      }
      if (url === '/api/v1/roles') {
        return jsonResponse(MOCK_ROLES_RESPONSE);
      }
      if (url === '/api/v1/roles/BACKEND/demand?requirementType=ALL') {
        return jsonResponse(BACKEND_ALL_DEMAND);
      }
      if (
        url.startsWith(
          '/api/v1/roles/BACKEND/items/101/evidence?requirementType=ALL',
        )
      ) {
        return jsonResponse({
          ...JAVA_REQUIRED_EVIDENCE_12,
          requirementType: 'ALL',
        });
      }
      if (
        url.startsWith(
          '/api/v1/roles/BACKEND/items/102/evidence?requirementType=ALL',
        )
      ) {
        return pendingPostgres;
      }
      return jsonResponse({ message: 'not found' }, 404);
    });

    const user = userEvent.setup();
    renderApp(['/']);

    await screen.findByRole('heading', { level: 1, name: /백엔드/ });
    await user.click(screen.getByRole('button', { name: /Java 16건 40%/ }));
    await user.click(
      await screen.findByRole('button', { name: '근거 공고 16건 보기' }),
    );

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('테크기업 1')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: '근거 패널 닫기' }));
    await user.click(screen.getByRole('button', { name: /PostgreSQL 10건 25%/ }));
    await user.click(
      await screen.findByRole('button', { name: '근거 공고 10건 보기' }),
    );

    const nextDialog = await screen.findByRole('dialog');
    expect(
      within(nextDialog).getByText('근거 공고를 불러오는 중입니다'),
    ).toBeInTheDocument();
    expect(within(nextDialog).queryByText('테크기업 1')).not.toBeInTheDocument();

    resolvePostgres(jsonResponse(STATUS_MIXED_EVIDENCE_3));
    expect(await within(nextDialog).findByText('알파랩스')).toBeInTheDocument();
  });
});
