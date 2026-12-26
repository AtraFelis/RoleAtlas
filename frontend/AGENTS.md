# RoleAtlas Frontend Guide (`frontend/`)

React 19 + TypeScript + Vite 8 SPA served by Nginx (`frontend/Dockerfile`, `frontend/nginx.conf`). Proxies `/api/*` to the Phase 3 read-only REST API (`backend:8080`).

## Commands

```bash
cd frontend
npm install --no-audit --no-fund
npm run typecheck   # tsc --noEmit
npm test            # vitest run (jsdom + Testing Library)
npm run build       # tsc --noEmit && vite build
```

## Architecture

- `src/api/`:
  - `types.ts`, `client.ts`, `queries.ts`: Typed clients and `@tanstack/react-query` v5 hooks (`staleTime: 5m`, pagination-only `placeholderData` on evidence queries, no retry on 4xx) for `/api/v1/features`, `/skills/catalog`, `/roles`, `/demand`, `/evidence` (`seniority`, `coSkillId`, `companyName`, `periodBucket`), `/associations/{skillId}`, `/compare/roles`, `/health`.
  - Feature API modules: `experienceGapApi.ts`, `personalGapApi.ts`, `trendsAndCompaniesApi.ts`.
- `src/data/themes.ts` & `src/styles/tokens.css`: All 8 WCAG 2.2 AA themes (`forest-ochre` default, `forest-dark`, `lavender-press`, `newsprint`, `night-edition`, `gazette-mono`, `swiss-poster`, `riso-pastel`) including Phase 5 semantic chart & badge tokens (`--chart-entry`, `--chart-experienced`, `--chart-connector`, `--chart-series-1..5`, `--badge-repeat/warning/preview-*`).
- `src/utils/userProfileStore.ts`: Storage abstraction (`LocalStorageUserProfileStore` with `QuotaExceeded`/restricted-mode memory fallback) for selected role, recent roles (max 4), theme, and personal gap profile. UI components must never access `localStorage` directly.
- `src/components/`:
  - `AppShell.tsx`, `Header.tsx`, `FeatureGate.tsx` (hybrid gating + `?preview=all` / `VITE_ENABLE_PREVIEW_FEATURES=true`), `Footer.tsx`
  - `RoleHeroBar.tsx`, `RoleSearchCombobox.tsx`, `SampleKpiStrip.tsx`, `DemandSection.tsx`, `KeywordDetailTable.tsx`, `SkillAssociationsPanel.tsx`
  - `EvidenceDrawer.tsx`, `ThemeSettingsDrawer.tsx`: Native `<dialog>` right slide-over drawers using `src/utils/useNativeDialog.ts` (`showModal()`, `closedby="any"` + Safari pointerdown/pointerup fallback).
- `src/pages/`:
  - `DashboardPage.tsx` (`/`, `/roles/:roleCode`), `RoleComparePage.tsx` (`/compare`), `ExperienceGapPage.tsx` (`/experience-gap`), `PersonalGapPage.tsx` (`/personal-gap`), `TrendsPage.tsx` (`/trends`), `CompaniesPage.tsx` (`/companies`).
- Keep UI features strictly backed by verified backend APIs (no client-fabricated stats, CSV export, or unimplemented filters).

## 8-Theme Maintenance Checklist

1. **No hardcoded colors**: `src/styles/app.css`, `phase5d.css`, `phase5e.css`, `phase5f.css`, and JSX (including inline SVG charts) must only use CSS variables from `src/styles/tokens.css`.
2. **Update all 8 theme blocks together**: Any new or renamed token must be added to `:root` AND all 8 `[data-theme="..."]` blocks (`forest-ochre`, `forest-dark`, `lavender-press`, `newsprint`, `night-edition`, `gazette-mono`, `swiss-poster`, `riso-pastel`).
3. **Preserve `color-scheme`**: Keep `color-scheme: light;` on the 6 light themes and `color-scheme: dark;` on `forest-dark` and `night-edition`.
4. **Sync pre-render init script**: If theme IDs change, update `index.html`, `src/data/themes.ts`, and `src/styles/tokens.css` together.
5. **Dialog & scroll discipline**: Never set `display` unconditionally on `<dialog>` (scope to `dialog[open]`), and never lock `body` with `overflow: hidden`; rely on `dialog:modal` and `dialog::backdrop` `overscroll-behavior: contain`.
6. **Non-color status badges**: Always pair text labels (`모집 중`, `마감됨`, `원문 확인 불가`, `필수`, `우대`, `미구분`) with semantic token colors.

## Risk Tier & Hygiene

- Keep `package-lock.json`, `node_modules/`, and `dist/` out of git (`frontend/.gitignore`) so PR diffs remain readable for `pr-review-lite`.
- Avoid sensitive filename tokens (`auth`, `oauth`, `jwt`, `permission`, `security`, `secret`, `migration`, `deploy`, `collector`, `dedup`, `extraction`, `llm`) under `frontend/` unless the change genuinely belongs to a high-risk domain.
