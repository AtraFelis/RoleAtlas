# 디자인 가이드

RoleAtlas Phase 4(`frontend/`)는 [Remix SaaS 프로토타입](../design/roleatlas-remix-saas-admin-and-workspace/index.html)의 시각 디자인 시스템과 **8개 고대비 컬러 테마(WCAG 2.2 AA)** 를 채택했다. [대시보드 시안 A](../design/roleatlas-dashboard.html)와 [대시보드 시안 B](../design/roleatlas-stitch-dashboard.html)([시안 A 미리보기](../design/roleatlas-dashboard-preview.png), [시안 B 미리보기](../design/roleatlas-stitch-preview.png))는 비교 기록으로 보존한다.

## MVP 화면 반영 범위

확정 명세([직무별 대시보드·근거 조회](specs/role-dashboard-evidence.md))와 Phase 3 읽기 전용 API(`GET /api/v1/roles`, `/demand`, `/evidence`, `/health`)에 1:1로 대응하는 기능만 유지하고, API가 없는 프로토타입 요소는 제외했다.

- **유지한 요소**: 8개 컬러 테마와 `ThemeSettingsDrawer`, 상단 고정 헤더, 직무 선택 바(10종, `OTHER` 분리 표시), 원래 직무명 목록, 전체·필수·우대 전환 세그먼트, 표본 구성 KPI 스트립(`전체 분석 공고 수`, `신입·주니어 비중`, 기술·역량 1위), 기술 스택/직무 역량 분리 순위, 우측 슬라이드오버 근거 패널(네이티브 `<dialog>`), 반응형(1280px/390px)·키보드 접근성.
- **제외한 프로토타입 요소**: 경력 수준 필터(`exp-tabs`), 신입 vs 경력 비교 차트, 개인 보유 기술 체크리스트·학습 추천 패널(`INT-014`), CSV 내보내기, 예시 수치·증감 델타.

## 8개 테마 CSS 토큰 유지보수 규칙

테마 원본은 `frontend/src/styles/tokens.css`와 `frontend/src/data/themes.ts`에 있다. 프런트엔드 UI 수정 시 아래 규칙을 반드시 지킨다(상세 개발 체크리스트는 `frontend/AGENTS.md` 참고).

1. **하드코딩 색상 금지**: `frontend/src/styles/app.css`와 React 컴포넌트에는 hex/rgb 색상값을 직접 적지 않는다. 모든 배경·텍스트·테두리·막대·배지·드로어 색상은 `tokens.css`의 CSS 변수를 참조한다.
2. **8개 테마 동시 갱신**: 새 색상·표면·상태 토큰을 추가하거나 이름을 바꿀 때는 `:root`와 아래 **8개 `[data-theme="..."]` 블록 전체**에 같은 토큰을 빠짐없이 정의한다.
   - 라이트(6종, `color-scheme: light`): `forest-ochre`(기본), `lavender-press`, `newsprint`, `gazette-mono`, `swiss-poster`, `riso-pastel`
   - 다크(2종, `color-scheme: dark`): `forest-dark`, `night-edition`
3. **FOUC 방지 스크립트 동기화**: 테마 ID를 추가·삭제·변경하면 `frontend/index.html`의 초기 `<script>` 허용 목록(`valid`), `frontend/src/data/themes.ts`(`THEMES`), `frontend/src/styles/tokens.css`를 함께 갱신한다.
4. **대비와 비색상 상태 표기**: 모든 테마에서 본문 텍스트와 배지 전경/배경 대비(WCAG 2.2 AA)를 유지한다. `모집 중`·`마감됨`·`원문 확인 불가` 및 `필수`·`우대`·`미구분` 상태는 색상만으로 구분하지 않고 텍스트 배지를 항상 병기한다.
5. **통계·빈 상태 구분**: 분석 공고 수(`totalPostings`)가 `0`인 직무는 비율(`%`)을 숨기고 빈 상태 안내를 보여 주며, `totalPostings > 0`인데 특정 탭(`필수`/`우대`) 항목만 없는 경우(`요구 공고 0건`)와 구분한다.
6. **접근성과 모달 패턴**: 근거 패널과 테마 설정 드로어는 네이티브 `<dialog>`(`showModal()`, `closedby="any"` + 폴백)를 사용하고, `:focus-visible` 초점 링(`--focus-ring`)과 `prefers-reduced-motion`을 유지한다.
