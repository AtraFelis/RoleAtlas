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

- `src/api/types.ts`, `client.ts`, `queries.ts`: 1:1 typed client for `/api/v1/roles`, `/roles/{roleCode}/demand`, `/roles/{roleCode}/items/{skillId}/evidence`, `/health`. Uses `@tanstack/react-query` v5 (`staleTime: 5m`, pagination-only `placeholderData` on evidence queries, no retry on 4xx).
- `src/data/themes.ts` & `src/styles/tokens.css`: All 8 WCAG 2.2 AA themes (`forest-ochre` default, `forest-dark`, `lavender-press`, `newsprint`, `night-edition`, `gazette-mono`, `swiss-poster`, `riso-pastel`).
- `src/components/`:
  - `Header.tsx`, `RoleHeroBar.tsx`, `SampleKpiStrip.tsx`, `DemandSection.tsx`, `Footer.tsx`
  - `EvidenceDrawer.tsx`, `ThemeSettingsDrawer.tsx`: Native `<dialog>` right slide-over drawers using `src/utils/useNativeDialog.ts` (`showModal()`, `closedby="any"` + Safari pointerdown/pointerup fallback).
- `src/pages/DashboardPage.tsx`: URL-synced React Router v7 routes (`/` and `/roles/:roleCode?type=ALL|REQUIRED|PREFERRED&item=<skillId>`), safe `localStorage` fallback (`roleatlas:selectedRoleCode`, `roleatlas.theme`).
- Strictly MVP-only: do NOT re-introduce prototype-only features without backend API support (experience filter, compare chart, personal checklist/recommendation, CSV export).

## 8-Theme Maintenance Checklist

1. **No hardcoded colors**: `src/styles/app.css` and JSX must only use CSS variables from `src/styles/tokens.css`.
2. **Update all 8 theme blocks together**: Any new or renamed token must be added to `:root` AND all 8 `[data-theme="..."]` blocks (`forest-ochre`, `forest-dark`, `lavender-press`, `newsprint`, `night-edition`, `gazette-mono`, `swiss-poster`, `riso-pastel`).
3. **Preserve `color-scheme`**: Keep `color-scheme: light;` on the 6 light themes and `color-scheme: dark;` on `forest-dark` and `night-edition`.
4. **Sync pre-render init script**: If theme IDs change, update `index.html`, `src/data/themes.ts`, and `src/styles/tokens.css` together.
5. **Dialog & scroll discipline**: Never set `display` unconditionally on `<dialog>` (scope to `dialog[open]`), and never lock `body` with `overflow: hidden`; rely on `dialog:modal` and `dialog::backdrop` `overscroll-behavior: contain`.
6. **Non-color status badges**: Always pair text labels (`모집 중`, `마감됨`, `원문 확인 불가`, `필수`, `우대`, `미구분`) with semantic token colors.

## Risk Tier & Hygiene

- Keep `package-lock.json`, `node_modules/`, and `dist/` out of git (`frontend/.gitignore`) so PR diffs remain readable for `pr-review-lite`.
- Avoid sensitive filename tokens (`auth`, `oauth`, `jwt`, `permission`, `security`, `secret`, `migration`, `deploy`, `collector`, `dedup`, `extraction`, `llm`) under `frontend/` unless the change genuinely belongs to a high-risk domain.
