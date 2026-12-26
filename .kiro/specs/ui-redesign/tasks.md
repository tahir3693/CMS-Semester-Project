# Implementation Plan: UI Redesign

## Overview

This plan restyles the Frontend (`frontend/`) in presentation only. It follows the design in `design.md`: tokens first, then pure helpers, shared primitives, restyled shared components, the PortalShell drawer, page migrations (student, faculty, hostel, login), charts, and verification tests.

All code is JavaScript (React, Vite, Tailwind). All commands run in `frontend` with `npm test -- --run` (never watch mode) and `npm run build`.

Constraints that apply to every task:

- Do not change API calls (URLs, methods, payloads), `services/api.js`, `context/AuthContext.jsx`, `ProtectedRoute.jsx`, `App.jsx`, route paths, role guards, `config/sidebarItems.js` paths and roles, `useApiResource`, `utils/errorMessage.js`, or any attendance or grade calculation (Requirements 9.1, 9.2).
- Keep exported names, props and callback signatures of existing components. Add optional props only (Requirements 4.1, 9.5).
- Color literals live only in `tailwind.config.js`. Use token class names elsewhere. No arbitrary spacing values such as `p-[13px]`. No default palette classes such as `gray-*` or `indigo-*`.
- Existing tests are not rewritten. They must keep passing.
- Property tests use `fast-check` with `numRuns: 100` and a tag comment `Feature: ui-redesign, Property N: <title>`. One test per property.

## Tasks

- [x] 1. Dependencies and design tokens
  - [x] 1.1 Add dependencies to `frontend/package.json`
    - Add `lucide-react` and `recharts` to `dependencies`. Add `fast-check` to `devDependencies`. Run `npm install` in `frontend`.
    - Add no other UI, component, styling, icon or font package.
    - _Requirements: 1.2, 1.3, 1.4, 1.5, 1.6_

  - [x] 1.2 Define tokens, base styles and the Inter font
    - Update `frontend/tailwind.config.js` with the primary, neutral, success, warning and danger scales, the `sans` family starting with `Inter`, the `card` and `raised` shadows and the `drawer` transition property, as specified in the design.
    - Update `frontend/src/index.css` with the `@layer base` rules (font, body background and text, `h1`, global `:focus-visible` ring) and the `prefers-reduced-motion` rule.
    - Add the Inter `preconnect` and stylesheet `<link>` tags to `frontend/index.html`.
    - _Requirements: 1.1, 1.6, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 3.1, 7.1, 7.2, 7.11_

  - [x] 1.3 Create `frontend/src/lib/chartColors.js`
    - Resolve `primary`, `success`, `warning`, `danger`, `grid` and `axis` colors from `tailwind.config.js` through `tailwindcss/resolveConfig`. If Vite cannot bundle it, read `theme.extend.colors` from the config import instead.
    - Confirm the import resolves by running `npm run build` in `frontend`.
    - _Requirements: 2.8, 2.9_

- [x] 2. Pure helpers
  - [x] 2.1 Create `frontend/src/utils/designRules.js`
    - Export `findHardcodedColors`, `findArbitrarySpacing`, `findDefaultPaletteClasses` and `findForbiddenDependencies` as specified in the design. Avoid false positives on URL fragments such as `href="#main"`.
    - _Requirements: 1.5, 2.7, 2.8, 3.4, 3.5, 10.1, 10.2_

  - [x] 2.2 Write property tests for the design-rule helpers in `utils/designRules.test.js`
    - **Property 1: Hardcoded colors are detected exactly**
    - **Property 2: Arbitrary spacing values are detected exactly**
    - **Property 3: Forbidden dependency check**
    - **Validates: Requirements 2.7, 2.8, 3.4, 3.5, 1.5, 10.2**

  - [x] 2.3 Create `frontend/src/utils/contrast.js` and `frontend/src/design/contrastPairs.js`
    - Export `relativeLuminance`, `contrastRatio` and `meetsAA`. List every text and background token pair used in the app in `contrastPairs`, including badge tone pairs such as `success.800` on `success.100`.
    - _Requirements: 7.6, 10.8_

  - [x] 2.4 Write property test for contrast in `utils/contrast.test.js`
    - **Property 4: Contrast ratio is well formed and token pairs meet AA**
    - Resolve each pair from `tailwind.config.js` and assert it meets 4.5, or 3 when marked `large`.
    - **Validates: Requirements 7.6, 10.8**

  - [x] 2.5 Create `frontend/src/utils/chartData.js`
    - Export `ATTENDANCE_THRESHOLD` (75), `toSeries`, `attendanceColorKey` and `summarizeSeries`. `attendanceColorKey` returns `success` at 75 or more, `warning` from 65 up to below 75, and `danger` below 65.
    - _Requirements: 8.1, 8.2, 8.4, 8.5_

  - [x] 2.6 Write property tests for chart helpers in `utils/chartData.test.js`
    - **Property 6: Attendance color follows the 75 percent threshold**
    - **Property 7: Series conversion preserves valid rows**
    - **Property 8: Chart summary mentions every value**
    - **Validates: Requirements 8.1, 8.2, 8.4, 8.5**

  - [x] 2.7 Create `frontend/src/hooks/drawerReducer.js` and `frontend/src/hooks/useDrawer.js`
    - Implement `initialDrawerState` and `drawerReducer` with the events `TOGGLE`, `OPEN`, `CLOSE`, `ESCAPE`, `BACKDROP`, `NAVIGATE` and `RESIZE_DESKTOP`.
    - `useDrawer` returns `{ open, toggle, close, menuButtonRef, drawerRef }`. It registers the Escape `keydown` listener, a `matchMedia('(min-width: 1024px)')` listener (skipped when `matchMedia` is unavailable), the `overflow-hidden` body class with cleanup on close and unmount, focus move on open, focus return on close, and Tab wrapping inside the drawer.
    - _Requirements: 6.3, 6.4, 6.5, 6.6_

  - [x] 2.8 Write property test for the drawer reducer in `hooks/drawerReducer.test.js`
    - **Property 9: Drawer reducer transitions**
    - Include the idempotence of the closing events.
    - **Validates: Requirements 6.3, 6.4, 6.6**

- [x] 3. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Shared primitives in `frontend/src/components/ui/`
  - [x] 4.1 Create `Button.jsx` and `IconButton.jsx`
    - `Button`: variants `primary`, `secondary`, `danger`, `ghost`; sizes `md`, `sm`; `loading` shows a `Loader2` icon, sets `aria-busy` and disables the button; optional `leftIcon`. Include `min-h-10 min-w-10`, `rounded-lg` and `focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2`.
    - `IconButton`: requires `icon` and `label`, sets `aria-label`, marks the icon `aria-hidden="true"`, and logs a development error when `label` is empty.
    - _Requirements: 3.3, 4.4, 6.12, 7.1, 7.2, 7.4, 7.5_

  - [x] 4.2 Create `Input.jsx`, `Select.jsx` and `Textarea.jsx`
    - Each renders a visible `<label htmlFor>` with an id from `useId()` when `id` is omitted, supports `ariaLabel`, `hint` and `error`, sets `aria-invalid` and `aria-describedby` when `error` is set, and uses `min-h-10 rounded-lg border border-neutral-300 text-sm` with the focus ring classes (`border-danger-600` on error).
    - _Requirements: 3.3, 4.4, 6.12, 7.1, 7.2, 7.3, 7.8_

  - [x] 4.3 Create `Card.jsx`
    - Props `as`, `title`, `actions`, `className`, `children`. Always include `rounded-xl border border-neutral-200 bg-white shadow-card p-4 sm:p-6`. Render `title` as `<h2 className="text-lg font-semibold">`.
    - _Requirements: 3.2, 4.4, 4.6_

  - [x] 4.4 Write property test for form fields in `components/ui/ui.test.jsx`
    - **Property 13: Form fields are labelled and report errors accessibly**
    - **Validates: Requirements 7.3, 7.8**

  - [x] 4.5 Write property tests for buttons and cards in `components/ui/ui.test.jsx`
    - **Property 14: Icon-only buttons have an accessible name**
    - **Property 15: Shared interactive components keep their class contract**
    - **Validates: Requirements 3.2, 3.3, 6.12, 7.1, 7.2, 7.4, 7.5, 10.7**

- [x] 5. Restyle existing shared components
  - [x] 5.1 Restyle `StatusBadge.jsx`
    - Export `toneForStatus` and the tone class map. Map `approved`, `resolved`, `present`, `Normal` to success; `pending`, `in_progress`, `leave`, `Needs Attention` to warning; `rejected`, `open`, `absent`, `At Risk` to danger; others to neutral. Keep `rounded-full`, the text label and `data-status`.
    - _Requirements: 3.3, 4.1, 4.2, 7.7_

  - [x] 5.2 Write property test for `StatusBadge` in `components/StatusBadge.test.jsx` (extend)
    - **Property 5: StatusBadge tone and label**
    - **Validates: Requirements 3.3, 4.2, 7.7**

  - [x] 5.3 Create `Skeleton.jsx` and `PageHeader.jsx` in `frontend/src/components/`
    - `Skeleton.jsx` exports `SkeletonBlock`, `SkeletonCards`, `SkeletonTable`, `SkeletonList` and `SkeletonForm`, built from `animate-pulse motion-reduce:animate-none rounded-lg bg-neutral-200` blocks with `aria-hidden="true"`.
    - `PageHeader` renders the single page `h1` with `text-2xl font-semibold text-neutral-900`, optional description and actions.
    - _Requirements: 3.7, 5.1, 5.2, 5.3, 7.11_

  - [x] 5.4 Restyle `EmptyState.jsx`
    - Add optional `icon` (default `Inbox`) and `action` (`{ label, onClick }`). Render the icon with `aria-hidden="true"`, keep the message `No {itemName} yet.`, and render a `Button` only when `action` is provided.
    - _Requirements: 4.1, 5.5, 7.5_

  - [x] 5.5 Write property test for `EmptyState` in `components/EmptyState.test.jsx` (new)
    - **Property 12: Empty state shows icon, message and optional action**
    - **Validates: Requirements 5.5, 7.5**

  - [x] 5.6 Restyle `ResourceState.jsx`
    - Add optional `skeleton`, `emptyIcon` and `emptyAction` props. Loading renders `role="status"` with `aria-busy="true"`, the chosen skeleton variant (default `list`) and a visually hidden `Loading...` text. Error panels use `role="alert"`, an `AlertTriangle` or `ShieldAlert` icon and a `Button` labelled `Retry` only for kinds `network`, `server` and `unknown`. Status 401 renders `null`. Keep message selection through `getErrorMessage` unchanged.
    - _Requirements: 4.1, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 7.9, 9.5_

  - [x] 5.7 Write property tests for `ResourceState` in `components/ResourceState.test.jsx` (extend)
    - **Property 10: Loading state is announced for every skeleton variant**
    - **Property 11: Error state shows a friendly message and retry exactly when allowed**
    - **Validates: Requirements 5.3, 5.4, 5.6, 5.7, 7.9**

  - [x] 5.8 Restyle `SubmitButton`, `DataTable`, `DashboardCard`, `StatCard` and `CourseSelect`
    - `SubmitButton` becomes a thin wrapper over `Button variant="primary"` with its pending state passed as `loading` and its pending label kept.
    - `DataTable` wrapper `overflow-x-auto rounded-xl border border-neutral-200`, header `bg-neutral-50 text-sm font-medium text-neutral-600`, `divide-y`, row `hover:bg-neutral-50`.
    - `DashboardCard` and `StatCard` use `Card`. `CourseSelect` uses the shared `Select`.
    - _Requirements: 4.1, 4.3, 4.5, 4.6, 4.7, 6.11_

  - [x] 5.9 Restyle `ChatAssistant.jsx`
    - User bubble `bg-primary-600 text-white`, assistant bubble `bg-neutral-100 text-neutral-900`. Use shared `Input` and `Button` with a send icon. Keep props and the request logic unchanged.
    - _Requirements: 4.1, 4.5, 4.8_

- [x] 6. PortalShell, Navbar, Sidebar and drawer
  - [x] 6.1 Restyle `Navbar.jsx` and `Sidebar.jsx`
    - `Navbar` renders a `<header>`, no `h1`, and a menu `IconButton` visible below `lg` with accessible names `Menu` and `Close menu`, `aria-expanded` and `aria-controls`. New optional props `menuOpen` and `menuControlsId`.
    - `Sidebar` renders `<aside>` with `<nav aria-label="Portal navigation">`, optional `variant` and `id`, active link `bg-primary-50 text-primary-700 font-semibold`, links with `min-h-10` and focus rings.
    - _Requirements: 4.1, 6.12, 7.1, 7.4, 7.10_

  - [x] 6.2 Rebuild the `PortalShell.jsx` layout on `useDrawer`
    - Use the markup and classes from the design: backdrop `fixed inset-0 z-30 bg-neutral-900/50 lg:hidden`, drawer container `fixed inset-y-0 left-0 z-40 w-64 ... lg:static lg:translate-x-0 lg:visible` with `-translate-x-full invisible` when closed, `motion-reduce:transition-none`, and `<main className="min-w-0 flex-1 p-4 sm:p-6">`. The drawer switch moves from `md` to `lg`. Keep the `Outlet`, props and role behavior unchanged.
    - _Requirements: 4.1, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 7.10, 7.11_

  - [x] 6.3 Write DOM tests for the drawer in `components/PortalShell.test.jsx`
    - Assert the drawer opens on menu activation and closes on Escape, backdrop click and link selection. Assert focus moves into the drawer and returns to the menu button, `body` has `overflow-hidden` only while open, and `header`, `nav[aria-label]` and `main` exist. Assert the responsive class strings (`lg:static`, `-translate-x-full`, `motion-reduce:transition-none`).
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 7.10, 7.11, 10.6_

- [x] 7. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 8. Student portal pages
  - [x] 8.1 Migrate `student/Dashboard.jsx`, `Profile.jsx`, `Courses.jsx` and `Timetable.jsx`
    - Wrap in `<div className="space-y-6">`. Render `PageHeader` outside `ResourceState` with a title equal to the Sidebar label. Pass `loading`, `error`, `reload` and a fitting `skeleton` variant to `ResourceState`. Replace raw form controls and card markup with `Input`, `Select`, `Textarea`, `Card`. Use the card grid `grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4` for stat cards. Leave API calls unchanged.
    - _Requirements: 3.4, 3.5, 3.6, 4.5, 4.6, 5.1, 5.2, 5.3, 5.5, 5.6, 5.8, 6.8, 6.9, 6.10, 9.1_

  - [x] 8.2 Migrate `student/Attendance.jsx` and `Results.jsx`
    - Apply the same page pattern. Keep attendance and result calculations and display values unchanged.
    - _Requirements: 3.4, 3.5, 3.6, 4.5, 4.6, 5.1, 5.2, 5.3, 5.5, 5.6, 5.8, 9.1, 9.2_

  - [x] 8.3 Migrate `student/Announcements.jsx`, `Assistant.jsx`, `Hostel.jsx` and `Complaints.jsx`
    - Apply the same page pattern. Use `Input`, `Select`, `Textarea` and `SubmitButton` in the hostel application and complaint forms, with field errors shown through the shared components. Offer an `emptyAction` only where the student role can create the missing item.
    - _Requirements: 4.5, 4.6, 5.1, 5.2, 5.3, 5.5, 5.6, 5.8, 7.8, 9.1_

- [x] 9. Faculty portal pages
  - [x] 9.1 Migrate `faculty/Dashboard.jsx`, `Courses.jsx`, `Timetable.jsx`, `Announcements.jsx` and `Assistant.jsx`
    - Apply the page pattern from task 8.1. Keep API calls unchanged.
    - _Requirements: 3.4, 3.5, 3.6, 4.5, 4.6, 5.1, 5.2, 5.3, 5.5, 5.6, 5.8, 9.1_

  - [x] 9.2 Migrate `faculty/MarkAttendance.jsx`, `Marks.jsx` and `Insights.jsx`
    - Replace the `h2` heading in `Marks.jsx` with `PageHeader`. Pages that call `api` directly keep their request code and pass equivalent state to `ResourceState`. Keep the attendance mark and mark-save logic unchanged. Existing tests `MarkAttendance.test.jsx` and `facultyPages.test.jsx` must still pass.
    - _Requirements: 3.4, 3.5, 3.6, 4.5, 4.6, 5.1, 5.2, 5.3, 5.5, 5.6, 5.8, 9.1, 9.2_

- [x] 10. Hostel portal pages
  - [x] 10.1 Migrate `hostel/Dashboard.jsx`, `Rooms.jsx` and `Allocation.jsx`
    - Apply the page pattern. Keep room, bed and allocation logic unchanged.
    - _Requirements: 3.4, 3.5, 3.6, 4.5, 4.6, 5.1, 5.2, 5.3, 5.5, 5.6, 5.8, 9.1_

  - [x] 10.2 Migrate `hostel/Applications.jsx`, `Complaints.jsx` and `Announcements.jsx`
    - Apply the page pattern. Use `StatusBadge` for application and complaint status. Keep approve, reject and resolve handlers unchanged.
    - _Requirements: 4.2, 4.5, 4.6, 5.1, 5.2, 5.3, 5.5, 5.6, 5.8, 9.1_

- [x] 11. Login page
  - [x] 11.1 Migrate `auth/Login.jsx` and `auth/NoPortal.jsx`
    - `Login` renders one `h1`, a labelled form using `Input`, a `SubmitButton` in the primary style, and an inline `role="alert"` message with the existing failure text. Keep the login request, token storage and redirect logic unchanged. `NoPortal` gets one `h1` and Card styling.
    - _Requirements: 4.5, 4.6, 5.1, 5.9, 7.3, 7.9, 9.1_

- [x] 12. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 13. Charts
  - [x] 13.1 Create `charts/ChartCard.jsx`
    - Render `Card` with an `h2` title, a `sr-only` summary paragraph, and the chart inside `ResponsiveContainer` (`width="100%"`, default height 280) with the chart wrapper `aria-hidden="true"`. Render `EmptyState` when `data` is empty.
    - _Requirements: 8.2, 8.3, 8.4_

  - [x] 13.2 Create `charts/AttendanceChart.jsx` and `charts/MarksChart.jsx`
    - `AttendanceChart` maps rows with `toSeries`, colors each bar with `attendanceColorKey` and `chartColors`, and draws a reference line at 75. `MarksChart` draws grouped bars using `primary` for the first series and `success` for the second.
    - _Requirements: 2.9, 8.1, 8.5_

  - [x] 13.3 Write chart component tests in `components/charts/charts.test.jsx`
    - Mock `ResponsiveContainer`. Assert `ChartCard` shows the `sr-only` summary, uses `ResponsiveContainer`, and renders `EmptyState` for empty data. Assert `chartColors` equals the values resolved from `tailwind.config.js`.
    - _Requirements: 2.9, 8.2, 8.3, 8.4_

  - [x] 13.4 Wire charts into the student pages
    - Add `AttendanceChart` to `student/Attendance.jsx` and `student/Dashboard.jsx` where per-course percentages are already in the fetched data, and `MarksChart` to `student/Results.jsx`. Add no new API call or field. Skip the chart on any page whose response has no per-item percentages.
    - _Requirements: 8.1, 8.2, 8.5, 8.6, 9.1_

  - [x] 13.5 Wire charts into the faculty pages
    - Add a grouped chart to `faculty/Insights.jsx`, a marks chart to `faculty/Marks.jsx` and an attendance chart to the `faculty/MarkAttendance.jsx` summary, using data already fetched. Add no new API call or field.
    - _Requirements: 8.1, 8.2, 8.5, 8.6, 9.1_

- [x] 14. Verification tests
  - [x] 14.1 Write the design-rule scan test in `designRules.scan.test.js`
    - Scan every non-test `.js` and `.jsx` file under `frontend/src` (skip `*.test.js` and `*.test.jsx`) and `frontend/index.html`. Fail on any result from `findHardcodedColors`, `findArbitrarySpacing` or `findDefaultPaletteClasses`, excluding `tailwind.config.js`. Also fail when a raw `<input>`, `<select>` or `<textarea>` tag appears in `pages/`.
    - _Requirements: 2.7, 2.8, 3.4, 3.5, 4.4, 4.5, 10.1_

  - [x] 14.2 Write the dependency and token smoke tests in `designSystem.test.js`
    - Assert `package.json` has `lucide-react` and `recharts` in `dependencies`, passes `findForbiddenDependencies`, and has no font package. Assert `index.html` has the Inter link. Assert the resolved config has all palette scales and steps, an `Inter` first `sans` family, and the `card` and `raised` shadows. Assert `index.css` applies the body tokens.
    - _Requirements: 1.4, 1.5, 1.6, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 10.2_

  - [x] 14.3 Write the page-state table tests in `pages/pageStates.test.jsx`
    - For every route page of the student, faculty and hostel portals plus Login, with mocked `api`: a pending request shows one `h1` equal to the Sidebar label, a `role="status"` region and a skeleton; an empty response on list pages shows the Empty_State icon and message; a failing request shows `role="alert"` with a retry control. Compare each title with `config/sidebarItems.js`.
    - _Requirements: 5.1, 5.2, 5.3, 5.5, 5.6, 5.9, 10.3, 10.4, 10.5_

  - [x] 14.4 Write behavior-preservation tests in `pages/apiPreservation.test.jsx`
    - Assert that representative pages call `api.get` and `api.post` with the same URLs and payloads as before the restyle, and that `DataTable`, `ChatAssistant` and `SubmitButton` have the class and content checks listed in the design.
    - _Requirements: 4.3, 4.7, 4.8, 6.11, 8.6, 9.1, 9.5_

- [x] 15. Final checkpoint - Ensure all tests pass
  - Run `npm test -- --run` and `npm run build` in `frontend`. Ensure all tests pass and the build succeeds, ask the user if questions arise.
  - _Requirements: 9.3, 9.4_

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP.
- Each task references specific requirements for traceability.
- Checkpoints ensure incremental validation.
- Property tests validate the universal correctness properties 1 to 15 from `design.md`.
- Horizontal scroll from 320 to 1920 px (Requirement 6.7) and the visual result of colors, spacing and shadows are checked manually in a browser at 320, 768, 1024 and 1920 px.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3", "2.1", "2.3", "2.5", "2.7"] },
    { "id": 3, "tasks": ["2.2", "2.4", "2.6", "2.8"] },
    { "id": 4, "tasks": ["3"] },
    { "id": 5, "tasks": ["4.1", "4.2", "4.3", "5.1", "5.3", "5.4"] },
    { "id": 6, "tasks": ["4.4", "5.2", "5.5", "5.6", "5.8", "5.9", "6.1"] },
    { "id": 7, "tasks": ["4.5", "5.7", "6.2"] },
    { "id": 8, "tasks": ["6.3"] },
    { "id": 9, "tasks": ["7"] },
    { "id": 10, "tasks": ["8.1", "8.2", "8.3", "9.1", "9.2", "10.1", "10.2", "11.1"] },
    { "id": 11, "tasks": ["12"] },
    { "id": 12, "tasks": ["13.1", "13.2"] },
    { "id": 13, "tasks": ["13.3", "13.4", "13.5"] },
    { "id": 14, "tasks": ["14.1", "14.2", "14.3", "14.4"] },
    { "id": 15, "tasks": ["15"] }
  ]
}
```
