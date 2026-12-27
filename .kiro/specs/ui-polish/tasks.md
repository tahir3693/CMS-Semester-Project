# Implementation Plan: UI Polish

## Overview

This plan upgrades the Frontend (`frontend/`) to a modern SaaS look, following `design.md`: theme foundation and dark mode, pure helpers with property tests, the UI_Kit, the data list, the app shell, login and 404, the assistant widget, dashboards, page migrations, and verification.

All code is JavaScript (React, Vite, Tailwind). Run frontend commands in `frontend` with `npm test -- --run` (never watch mode) and `npm run build`.

Constraints for every task:

- Presentation only. Do not edit anything under `backend/`, `services/api.js`, `context/AuthContext.jsx`, `ProtectedRoute.jsx`, `hooks/useApiResource.js`, or the paths and roles in `config/sidebarItems.js`. Do not change request URLs, methods or payloads, role guards, or attendance and grade calculations (Requirements 13.1 to 13.3).
- Add no package to `frontend/package.json` (Requirement 1.9).
- Color literals live only in `tailwind.config.js`. Use token class names elsewhere, `bg-surface` instead of `bg-white`, and no arbitrary spacing values.
- Keep exported names, props and callback signatures of existing components. Add optional props only. Old component paths keep working through re-exports.
- Update an existing test only when markup changed, and keep the intent of its assertion (Requirement 13.6).
- Property tests use `fast-check` with `numRuns: 100` and a tag comment `Feature: ui-polish, Property N: <title>`. One test per property.

## Tasks

- [ ] 1. Theme foundation and dark mode
  - [ ] 1.1 Update `frontend/tailwind.config.js` for dark mode
    - Set `darkMode: 'class'`. Export `palette` and `darkPalette` (dark `neutral` is the light neutral scale reversed; dark `surface` equals the dark `neutral-100`). Add `surface` and `scrim` colors.
    - Add an inline plugin that uses `addBase` to write `--c-neutral-<step>` and `--c-surface` RGB triplets for `:root` and `.dark`. Make `colors.neutral` and `colors.surface` read `rgb(var(--c-...) / <alpha-value>)`.
    - Extend the `prefers-reduced-motion` rule in `src/index.css` to cover `.animate-bounce`, and add `dark:` focus offset handling.
    - _Requirements: 1.2, 1.3, 2.1, 2.8, 12.4, 12.9_

  - [ ] 1.2 Create the theme module, storage helpers and hooks
    - Create `src/utils/safeStorage.js` (`readString`, `writeString`, `readBoolean`, `writeBoolean`, all catching storage errors). Create `src/theme/theme.js` with `THEME_KEY`, `isTheme`, `readStoredTheme`, `systemTheme`, `resolveInitialTheme`, `applyTheme`, `nextTheme`, `persistTheme`.
    - Create `src/context/ThemeContext.jsx` (`ThemeProvider`, `useTheme` with a no-op fallback outside the provider) and `src/hooks/useMediaQuery.js` (returns the fallback when `matchMedia` is missing).
    - _Requirements: 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.10_

  - [ ] 1.3 Wire the theme into the app entry
    - In `frontend/index.html` add the first-paint theme script, `description`, `theme-color` (value equal to `palette.primary[600]`), `og:title` and `og:description` meta tags, the favicon link, and the default title. Create `frontend/public/favicon.svg`.
    - In `src/main.jsx` wrap the app in `ThemeProvider` outside `AuthProvider`.
    - _Requirements: 2.4, 2.10, 11.4, 11.7, 11.8_

  - [ ] 1.4 Migrate surfaces and color sources to the theme-aware palette
    - Replace `bg-white` with `bg-surface` in all non-test files under `src`. Replace `bg-neutral-900/50` backdrops with `bg-scrim/50`.
    - Update `src/design/contrastPairs.js` and `src/utils/contrast.test.js` to resolve tokens from `palette` and `darkPalette` per theme, and add dark pairs. Rewrite `src/lib/chartColors.js` to export `getChartColors(theme)` plus the light default export. Update `designSystem.test.js` and `components/charts/charts.test.jsx` where they used `resolveConfig`.
    - _Requirements: 1.2, 1.3, 2.8, 2.9, 7.11, 12.8, 13.6_

  - [ ] 1.5 Write property tests for the theme in `theme/theme.test.js` and `utils/contrast.test.js`
    - **Property 1: Initial theme resolution**
    - **Property 2: Theme toggle round trip and persistence**
    - **Property 3: Token pairs meet AA contrast in both themes**
    - Add example tests for an unavailable `localStorage`, and a smoke test that runs the `index.html` first-paint script against stubbed storage and compares it with `resolveInitialTheme`.
    - **Validates: Requirements 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 11.2, 12.8, 13.8**

- [ ] 2. Pure helpers and configuration
  - [ ] 2.1 Create `src/utils/listQuery.js`
    - Export `DEFAULT_PAGE_SIZE`, `rowSearchText`, `filterRows`, `toggleSort`, `sortRows`, `pageCount`, `clampPage`, `paginate` and `listQueryReducer` as in the design.
    - _Requirements: 8.1, 8.2, 8.4, 8.6, 8.7, 8.8, 8.12_

  - [ ] 2.2 Create the small helper and config modules
    - `src/utils/identity.js` (`displayNameFromEmail`, `initialsFromName`), `src/utils/pageTitle.js` (`PORTAL_NAMES`, `pageTitleFor`), `src/utils/documentTitle.js` (`formatDocumentTitle`), `src/hooks/useDocumentTitle.js`, `src/utils/validateLogin.js`, `src/utils/loginError.js`, `src/utils/dashboardData.js` (`recentAnnouncements`, `percentageTrend`, `bedOccupancy`).
    - `src/config/sidebarIcons.js` (one `lucide-react` icon per existing sidebar path), `src/config/quickActions.js`, `src/config/assistantSuggestions.js` (at least three per role for `student` and `faculty`, reusing the current page suggestions).
    - _Requirements: 3.2, 3.4, 3.5, 4.6, 4.7, 4.8, 4.11, 4.12, 7.3, 7.4, 7.5, 7.7, 10.8, 11.5, 11.6_

  - [ ] 2.3 Create `src/components/ui/toastReducer.js`
    - Export `MAX_TOASTS` (4), `TOAST_DURATION_MS` (5000) and `toastReducer` handling `ADD` and `DISMISS`.
    - _Requirements: 5.3, 5.5, 5.6_

  - [ ] 2.4 Write property tests for list logic in `utils/listQuery.test.js`
    - **Property 8: Search returns exactly the matching rows**
    - **Property 9: Query state invariants**
    - **Property 10: Sort cycle**
    - **Property 11: Sorting orders correctly and keeps all rows**
    - **Property 12: Pagination slices and counts**
    - **Validates: Requirements 8.1, 8.2, 8.4, 8.6, 8.7, 8.8, 13.9**

  - [ ] 2.5 Write property tests for form and identity helpers
    - In `utils/validateLogin.test.js`: **Property 13: Login validation matches the reference predicate**
    - In `utils/pageTitle.test.js`: **Property 14: Top bar title equals the sidebar label**
    - In `utils/documentTitle.test.js`: **Property 15: Document title format**
    - In `utils/identity.test.js`: **Property 16: Identity derivation**
    - In `utils/safeStorage.test.js`: **Property 17: Sidebar collapse persistence round trip**
    - Add example tests for `loginErrorMessage` mapping (wrong credentials, network, other message).
    - **Validates: Requirements 3.4, 3.5, 3.10, 4.6, 4.7, 4.8, 4.11, 4.12, 11.5**

  - [ ] 2.6 Write property tests for toast and dashboard helpers
    - In `components/ui/toastReducer.test.js`: **Property 4: Dismissing a toast removes only that toast** and **Property 5: Toast list is capped at four, keeping the newest**
    - In `utils/dashboardData.test.js`: **Property 18: Recent announcements limit**, **Property 19: Percentage trend series**, **Property 20: Bed occupancy counts**
    - In `config/quickActions.test.js`: **Property 21: Quick actions point to allowed routes**
    - **Validates: Requirements 5.5, 5.6, 7.3, 7.4, 7.5, 7.7, 7.8**

- [ ] 3. Checkpoint - Ensure all tests pass
  - Run `npm test -- --run` in `frontend`. Ensure all tests pass, ask the user if questions arise.

- [ ] 4. UI_Kit components in `frontend/src/components/ui`
  - [ ] 4.1 Create `Badge.jsx` and rebuild `StatusBadge.jsx` on it
    - `Badge` supports tones `neutral`, `primary`, `success`, `warning`, `danger` from an exported `BADGE_TONES` map with `dark:` variants. `StatusBadge` keeps its status map, `toneForStatus`, label formatting and `data-status`.
    - _Requirements: 1.2, 1.6, 8.9, 12.7_

  - [ ] 4.2 Create `Tabs.jsx`
    - `tablist`, `tab` and `tabpanel` roles, `aria-selected`, `aria-controls`, roving `tabIndex`, Left, Right, Home and End keys with wrap-around.
    - _Requirements: 1.7_

  - [ ] 4.3 Create `useFocusTrap` hook and `Modal.jsx`
    - Extract focus-in, Tab wrap, Escape, focus return and body scroll lock into `src/hooks/useFocusTrap.js`, leaving `useDrawer` behavior unchanged. `Modal` renders in a portal with `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, a close `IconButton`, backdrop close and a `footer` slot.
    - _Requirements: 6.6, 6.7, 6.8, 6.9, 6.10_

  - [ ] 4.4 Create `Table.jsx` and rebuild `DataTable.jsx` on it
    - `Table` renders header row, rows with hover highlight, `aria-sort` and a sort button on sortable headers. `DataTable` keeps its props, empty state and horizontal scroll container.
    - _Requirements: 1.8, 8.5, 8.11_

  - [ ] 4.5 Create `Toast.jsx` (provider, region, hook)
    - `ToastProvider` uses `toastReducer`, 5-second timers paused on hover and focus-within, `role="status"` for success and info, `role="alert"` for error, dismiss `IconButton`, `motion-safe` entrance. `useToast` returns `{ notify, success, error, info, dismiss }` and a no-op fallback outside the provider. Add `ToastProvider` inside `AuthProvider` in `src/main.jsx`.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 12.9_

  - [ ] 4.6 Move `Skeleton`, `EmptyState`, `StatCard` and `PageHeader` into `components/ui`
    - Move each implementation into `components/ui` and leave a re-export at the old path (named and default exports). `StatCard` gains optional `icon` and `trend`. `PageHeader` calls `useDocumentTitle(title)`.
    - _Requirements: 1.1, 1.10, 7.1, 11.5, 11.6_

  - [ ] 4.7 Apply dark-mode and field updates to existing UI_Kit components
    - `Button`, `Card`, `IconButton`, `Input`, `Select`, `Textarea`, `Radio` use `bg-surface` and token classes valid in both themes. `Input` gains an optional `trailing` slot. Keep `min-h-10 min-w-10`, focus ring classes and `aria-` wiring.
    - _Requirements: 1.4, 1.5, 2.9, 6.1, 6.2, 6.3, 12.3, 12.4_

  - [ ] 4.8 Write component tests in `components/ui/ui.test.jsx` (extend) and per-component test files
    - Cover Button (variants, loading ignores clicks, `aria-busy`), Badge, Modal (roles, focus trap, Escape, focus return, scroll lock, danger action), Table (header, hover class, `aria-sort`), Tabs, Toast (roles, auto-dismiss with fake timers, pause on hover, dismiss control, cap), Skeleton, EmptyState, StatCard (icon) and PageHeader (single `h1`, sets `document.title`).
    - _Requirements: 1.4, 1.5, 1.8, 5.2, 5.3, 5.4, 6.6, 6.7, 6.8, 6.9, 6.10, 11.6, 13.7_

  - [ ] 4.9 Write property tests for UI components
    - **Property 6: Tabs keyboard navigation**
    - **Property 7: Badge renders its label with its tone**
    - **Validates: Requirements 1.6, 1.7**

- [ ] 5. Checkpoint - Ensure all tests pass
  - Run `npm test -- --run` in `frontend`. Ensure all tests pass, ask the user if questions arise.

- [ ] 6. Data list
  - [ ] 6.1 Create `DataList.jsx` and `CardList.jsx` in `frontend/src/components`
    - `DataList` composes the search `Input` with an `aria-label`, `Table` at 640 px and above (through `useMediaQuery`, fallback true), `CardList` below, status columns through `StatusBadge`, pagination controls (`Previous`, `Page X of Y`, `Next`, disabled at the bounds) shown only above the page size, and the no-match `EmptyState`. State comes from `listQueryReducer`. No request parameters or API calls.
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.7, 8.8, 8.9, 8.10, 8.11, 8.12_

  - [ ] 6.2 Write tests in `components/DataList.test.jsx`
    - With a mocked `matchMedia`: table at desktop width, card list at mobile width, search filtering and page reset, sort header cycling with `aria-sort`, pagination controls appear only above 10 rows and disable at the bounds, no-match empty state.
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.7, 8.8, 8.10, 8.11, 13.9_

- [ ] 7. App shell and assistant widget
  - [ ] 7.1 Upgrade `Sidebar.jsx` and add `hooks/useSidebarCollapsed.js`
    - Logo tile and portal name (`Student Portal`, `Faculty Portal`, `Hostel Portal`), icon per item from `config/sidebarIcons.js`, `collapsed` width `w-16` with `title` and accessible names, collapse control at Desktop_Width, active highlight with dark variants, `aria-current` from `NavLink`. The hook persists `cms-sidebar-collapsed` through `safeStorage`.
    - _Requirements: 3.1, 3.2, 3.3, 3.8, 3.9, 3.10_

  - [ ] 7.2 Upgrade `Navbar.jsx` and create `ThemeToggle.jsx` and `UserMenu.jsx` in `frontend/src/components`
    - Top bar shows the page title as a `<p>` from `pageTitleFor`, the theme toggle (`Sun` or `Moon`, label `Switch to dark theme` or `Switch to light theme`), and the user menu (avatar initials, display name, role `Badge`, logout menuitem, Escape and outside click close). Logout calls the existing `logout` and navigates to `/login`. Keep the menu `IconButton` labels `Menu` and `Close menu`.
    - _Requirements: 2.2, 2.3, 3.4, 3.5, 3.6, 3.7, 12.5_

  - [ ] 7.3 Update `PortalShell.jsx`
    - Add the skip link as first focusable element, `<main id="main-content" tabIndex={-1}>`, the collapsible sidebar and the new top bar. Keep `useDrawer`, drawer ids and classes (`portal-sidebar`, `lg:static`, `-translate-x-full`, `motion-reduce:transition-none`) and the `Outlet`.
    - _Requirements: 3.8, 3.11, 3.12, 3.13, 3.14, 12.6_

  - [ ] 7.4 Upgrade `ChatAssistant.jsx` and add `TypingIndicator`
    - Add optional `variant`, `autoFocus` and `onClose` props. Message list gets `role="log"`, bubbles get rounded avatars, the loading row becomes a `TypingIndicator` with `role="status"` and hidden text `Assistant is thinking...`, add a `Clear conversation` `IconButton` that empties messages. Keep the request, the 500-character limit, `data-testid="chat-history"`, Retry behavior and all current labels. Update `Assistant.jsx` pages to read suggestions from `config/assistantSuggestions.js`.
    - _Requirements: 10.6, 10.7, 10.9, 10.10, 10.11, 10.12, 10.14, 12.9_

  - [ ] 7.5 Create `AssistantWidget.jsx` and render it in `PortalShell`
    - Floating button with `aria-label`, `aria-expanded`, `aria-controls`, panel with `ChatAssistant variant="panel"` and role suggestions, focus to the input on open, Escape and close control return focus to the button, full width at Mobile_Width. Render only for `student` and `faculty`, and not on routes ending in `/assistant`.
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.8, 10.13, 10.15_

  - [ ] 7.6 Write and update shell and assistant tests
    - Update `PortalShell.test.jsx` (menu button selector, new landmarks) and `ChatAssistant.test.jsx` where markup changed. Add tests for skip link, sidebar collapse persistence and tooltips, `UserMenu` open and close and logout, theme toggle label and persistence, `AssistantWidget` open, close, suggested question, typing indicator, clear conversation, error with Retry, hidden for `hostel_admin` and on `/assistant` routes.
    - _Requirements: 3.3, 3.5, 3.6, 3.7, 3.9, 3.10, 10.1, 10.2, 10.4, 10.5, 10.7, 10.9, 10.10, 10.11, 10.15, 12.6, 13.6, 13.11_

- [ ] 8. Login and 404
  - [ ] 8.1 Rebuild `pages/auth/Login.jsx`
    - Split-screen layout with Brand_Panel at `lg`, logo above the form below `lg`, one `h1`, `noValidate` form using `validateLogin`, `Input error` messages, password show or hide `IconButton` with `aria-pressed`, `SubmitButton` pending label `Signing in...`, and a `role="alert"` message from `loginErrorMessage`. Call `useDocumentTitle('Sign in')`. Keep the login request, token storage and redirect.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10, 4.11, 4.12, 4.13_

  - [ ] 8.2 Create `pages/NotFound.jsx` and update `App.jsx`
    - `NotFound` renders one `h1`, text and a link to `dashboardPathFor(role)` or `/login`, and sets the document title. In `App.jsx` add `<Route path="/" element={<Home />} />` and change only the last `*` route to `NotFound`. Give `NoPortal` a document title.
    - _Requirements: 11.1, 11.2, 11.3, 11.5_

  - [ ] 8.3 Write and update tests for login and 404
    - Update `ChatAssistant.test.jsx`, `auth.test.jsx` and `navigationAndRequestStates.test.jsx` text expectations that referenced the old login heading or the old unmatched-path redirect. Add `Login.test.jsx` (validation messages with `aria-invalid`, no request while invalid, show or hide toggle, pending state, wrong-credentials and network messages) and `NotFound.test.jsx` (unmatched path renders 404, link target by role, `/` still redirects).
    - _Requirements: 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10, 4.11, 4.12, 11.1, 11.3, 13.6, 13.10, 13.12_

- [ ] 9. Checkpoint - Ensure all tests pass
  - Run `npm test -- --run` in `frontend`. Ensure all tests pass, ask the user if questions arise.

- [ ] 10. Dashboards and charts
  - [ ] 10.1 Make charts theme-aware and add new chart components
    - `AttendanceChart` and `MarksChart` read `getChartColors(theme)` from `useTheme()` and disable animation under `prefers-reduced-motion`. Add `charts/TrendChart.jsx` (line) and `charts/OccupancyChart.jsx` (donut) inside `ChartCard`.
    - _Requirements: 7.10, 7.11, 12.9_

  - [ ] 10.2 Upgrade `pages/student/Dashboard.jsx`
    - Stat_Cards with icons, `AttendanceChart` from existing attendance data, `TrendChart` titled `Percentage by course` only when `percentageTrend` is non-null, announcements limited by `recentAnnouncements`, and Quick_Actions from `config/quickActions.js`. Keep `/students/me/dashboard` and add only `GET` calls to endpoints the student pages already use.
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.7, 7.8, 7.9, 7.10_

  - [ ] 10.3 Upgrade `pages/faculty/Dashboard.jsx` and `pages/hostel/Dashboard.jsx`
    - Faculty: Stat_Cards with icons, bar chart of recent attendance counts, Quick_Actions. Hostel: Stat_Cards with icons, `OccupancyChart` from `bedOccupancy` over `GET /hostel/rooms`, Quick_Actions.
    - _Requirements: 7.1, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10_

- [ ] 11. Lists, forms, modals and toasts on pages
  - [ ] 11.1 Migrate student pages
    - Use `DataList` for courses, timetable, announcements and results tables, `StatusBadge` for statuses, `useToast` success and error toasts on the hostel application and complaint forms, and keep entered values on error. Keep all requests unchanged.
    - _Requirements: 5.7, 5.8, 6.1, 6.4, 6.5, 8.9, 8.13, 9.1, 9.6_

  - [ ] 11.2 Migrate faculty pages
    - Use `DataList` for courses, timetable, marks and student lists, toasts on mark attendance, marks and announcement submissions, and `Modal` where a confirmation or detail dialog fits. Keep requests and calculations unchanged.
    - _Requirements: 5.7, 5.8, 6.1, 6.4, 6.5, 6.11, 8.13, 9.1, 9.6_

  - [ ] 11.3 Migrate hostel pages
    - Use `DataList` for applications, rooms, allocations and complaints, move the application detail and reject-reason panel into `Modal` (danger variant for reject), toasts on approve, reject, resolve, room, bed and allocation actions. Keep requests unchanged.
    - _Requirements: 5.7, 5.8, 6.1, 6.10, 6.11, 8.9, 8.13, 9.1, 9.6_

- [ ] 12. Verification
  - [ ] 12.1 Extend the scan and smoke tests
    - Extend `designRules.scan.test.js` to fail on `bg-white` in non-test files and to allow a color literal only in `tailwind.config.js` and the `theme-color` meta line. Extend `designSystem.test.js` for `darkMode: 'class'`, the `palette`/`darkPalette` exports, `index.html` meta tags, favicon link and file, and an unchanged dependency list.
    - _Requirements: 1.3, 1.9, 2.1, 11.4, 11.7, 11.8_

  - [ ] 12.2 Update remaining existing tests for changed markup
    - Fix `pageStates.test.jsx`, `apiPreservation.test.jsx`, `pages.shell.test.jsx`, `facultyPages` and `MarkAttendance` tests only where markup changed (for example pagination, cards, toasts, modals), keeping each assertion's intent and every request assertion.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 13.1, 13.2, 13.6_

- [ ] 13. Final checkpoint - Ensure all tests pass
  - Run `npm test -- --run` and `npm run build` in `frontend`. Confirm `git diff --stat` shows no change under `backend/`. Ensure all tests pass and the build succeeds, ask the user if questions arise.
  - _Requirements: 13.3, 13.4, 13.5_

## Notes

- Property tests validate correctness properties 1 to 21 from `design.md`.
- Horizontal scroll from 320 to 1920 px, the visual quality of both themes, and a keyboard-only walkthrough (Requirements 2.9, 12.1, 12.10) are checked manually in a browser at 320, 768, 1024 and 1920 px.
- `AuthContext` stores only email and role, so the displayed user name is derived from the email address.
- No endpoint returns a GPA, so the student chart shows percentage by course.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "2.1", "2.2", "2.3"] },
    { "id": 1, "tasks": ["1.3", "1.4", "2.4", "2.5", "2.6", "4.1", "4.2", "4.3", "4.4", "4.6", "4.7"] },
    { "id": 2, "tasks": ["1.5", "4.5"] },
    { "id": 3, "tasks": ["3", "4.8", "4.9"] },
    { "id": 4, "tasks": ["5", "6.1", "7.1", "7.2", "7.4", "8.1", "8.2", "10.1"] },
    { "id": 5, "tasks": ["6.2", "7.3", "8.3", "10.2", "10.3"] },
    { "id": 6, "tasks": ["7.5", "11.1", "11.2", "11.3"] },
    { "id": 7, "tasks": ["7.6", "12.1", "12.2"] },
    { "id": 8, "tasks": ["9"] },
    { "id": 9, "tasks": ["13"] }
  ]
}
```
