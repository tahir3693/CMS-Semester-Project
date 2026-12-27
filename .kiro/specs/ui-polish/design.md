# Design Document

## Overview

This design upgrades the University CMS Frontend into a consistent, modern SaaS interface. It extends the finished `ui-redesign` work and changes presentation only: no file under `backend/`, no API call, route path, role guard or calculation changes.

Key decisions:

1. **UI_Kit lives in `components/ui`.** Missing components (`Badge`, `Modal`, `Table`, `Tabs`, `Toast`) are added. `Skeleton`, `EmptyState`, `StatCard` and `PageHeader` implementations move into `components/ui`, and the old paths become one-line re-exports so every existing import and test keeps working (Requirement 1.10).
2. **Dark mode through CSS variables for the neutral scale.** Tailwind runs with `darkMode: 'class'`. The `neutral` scale and a new `surface` token resolve to CSS variables that a Tailwind plugin writes for `:root` and `.dark`. The dark neutral scale is the light scale reversed (`neutral-50` in dark equals `neutral-900` in light), so the hundreds of existing `text-neutral-*`, `bg-neutral-*` and `border-neutral-*` classes work in both themes without edits. Primary and semantic scales stay fixed, and the few tinted surfaces (Badge tones, alerts, active nav item) carry explicit `dark:` variants from one tone map.
3. **All color literals stay in `tailwind.config.js`.** The config also exports `palette` (light scales) and `darkPalette` as named exports. Tests, the contrast helper and the chart colors read these exports, because `resolveConfig` would return `rgb(var(--...))` strings for variable-backed colors.
4. **Pure logic is separated from components.** Theme resolution, list search/sort/pagination, the toast reducer, login validation, title and identity helpers are plain functions, so they get property-based tests. Components stay thin.
5. **Safe defaults for new providers.** `useToast` and `useTheme` return working fallbacks outside their providers, so existing tests that render pages without the new providers keep passing.
6. **No new dependency.** Icons come from `lucide-react`, charts from `recharts`, both already installed.
7. **Data stays real.** No new endpoint or request parameter. A "GPA trend" is not possible because no endpoint returns a GPA. The student dashboard shows a percentage-by-course trend from the existing results response. The hostel occupancy chart counts bed statuses from the existing `/hostel/rooms` response (one extra `GET` to an existing endpoint, same URL the Rooms page uses).
8. **404 scope.** Unknown paths inside `/student`, `/faculty` and `/hostel` keep redirecting to the portal dashboard (existing nested `*` routes). Only the top-level fallback changes: it renders `NotFound`, and a new explicit `/` route keeps the old `Home` redirect.

### Assumptions

- The user's display name is derived from the stored email (`jane.doe@x.edu` becomes `Jane Doe`) because `AuthContext` stores only `{email, role}`. No API call is added.
- Existing tests that break because markup changed are updated in place, keeping their intent (Requirement 13.6). Known cases: `PortalShell.test.jsx` finds the menu button with `/menu/i`, which will also match the user menu control. `ChatAssistant.test.jsx` expects the login text `University CMS Login`. `designSystem.test.js`, `contrast.test.js` and `charts.test.jsx` resolve colors through `resolveConfig`.
- Charts for faculty keep the existing recharts components. Only the color source becomes theme-aware.

## Architecture

```mermaid
flowchart TD
  main[main.jsx] --> TP[ThemeProvider]
  TP --> AP[AuthProvider]
  AP --> TO[ToastProvider]
  TO --> Router[BrowserRouter + App]
  Router --> Login
  Router --> NotFound
  Router --> PS[PortalShell]
  PS --> SB[Sidebar: logo, portal name, icon links, collapse]
  PS --> TB[Top bar: title, ThemeToggle, UserMenu]
  PS --> Main[main: Outlet]
  PS --> AW[AssistantWidget: student and faculty only]
  Main --> Pages[Pages: PageHeader + ResourceState + DataList + Modal]
  AW --> CA[ChatAssistant variant=panel]
  Pages --> UIKit[components/ui]
  SB --> UIKit
  TB --> UIKit
  Pages --> Logic[utils: listQuery, dashboardData, identity, pageTitle]
  TP --> ThemeLogic[theme/theme.js]
```

Provider order: `ThemeProvider` wraps everything so Login and 404 follow the stored theme. `ToastProvider` sits inside `AuthProvider` and outside the router content so pages can call `useToast`.

First-paint theme: an inline script in `index.html` `<head>` applies the `dark` class before React renders. A test runs that script against stubbed storage and compares the result with `resolveInitialTheme`.

## Components and Interfaces

### Theme (`src/theme/theme.js`, `src/context/ThemeContext.jsx`)

```js
export const THEME_KEY = 'cms-theme'            // 'light' | 'dark'
export function isTheme(v)                       // v === 'light' || v === 'dark'
export function readStoredTheme(storage)         // 'light'|'dark'|null; null on invalid value or any throw
export function systemTheme(matchMedia)          // 'dark' if (prefers-color-scheme: dark) matches, else 'light'; 'light' if matchMedia missing
export function resolveInitialTheme({ storage, matchMedia })  // stored ?? systemTheme
export function applyTheme(theme, root = document.documentElement)  // toggles 'dark' class, sets color-scheme
export function nextTheme(theme)                 // 'dark' <-> 'light'
export function persistTheme(storage, theme)     // try/catch, never throws
```

`ThemeProvider` holds `theme`, exposes `{ theme, toggleTheme }` through `useTheme()`. The toggle calls `nextTheme`, `applyTheme`, `persistTheme`. Default context value (no provider) is `{ theme: 'light', toggleTheme() {} }`.

`useMediaQuery(query, fallback = false)` (`hooks/useMediaQuery.js`) wraps `matchMedia` with a change listener and returns `fallback` when `matchMedia` is unavailable (jsdom). Data_List uses it with `(min-width: 640px)` and fallback `true`, so tests render the table.

### Tailwind config (`tailwind.config.js`)

- `darkMode: 'class'`.
- Named exports `palette` (primary, neutral, success, warning, danger, `surface: '#ffffff'`, `scrim`) and `darkPalette` (`neutral` reversed from `palette.neutral`, `surface` equals the dark `neutral-100`).
- A small inline plugin uses `addBase` to emit `--c-neutral-<step>` and `--c-surface` as space-separated RGB triplets under `:root` and `.dark`. `colors.neutral[step]` and `colors.surface` become `rgb(var(--c-...) / <alpha-value>)`.
- `scrim` is a fixed color for modal and drawer backdrops (`bg-scrim/50`) so it does not invert.
- `bg-white` in components is replaced by `bg-surface` (grep-and-replace in non-test files). `text-white` on filled buttons stays.

### UI_Kit (`src/components/ui`)

| Component | Props and behavior |
|---|---|
| `Button` (existing) | Add `dark:` focus offset color. `loading` sets `aria-busy`, shows `Loader2`, ignores clicks. |
| `Card` (existing) | `bg-surface border-neutral-200`. |
| `Input`, `Select`, `Textarea` (existing) | `bg-surface text-neutral-900 border-neutral-300`; `Input` gains optional `trailing` slot (used by the password toggle). |
| `Badge` | `tone: neutral \| primary \| success \| warning \| danger`, `children`, optional `icon`. Tone classes live in one exported `BADGE_TONES` map including `dark:` variants (`bg-success-100 text-success-800 dark:bg-success-900 dark:text-success-100`). `StatusBadge` renders `Badge` using its existing status-to-tone map and keeps `data-status`. |
| `Modal` | `open`, `onClose`, `title`, `children`, `footer`, `size`. Portal to `document.body`, `role="dialog"`, `aria-modal`, `aria-labelledby`. Reuses a `useFocusTrap(containerRef, active, onEscape)` hook extracted from `useDrawer` logic (focus in, Tab wrap, Escape, focus return, `overflow-hidden` on body). |
| `Table` | `columns`, `rows`, `sort`, `onSort`, `rowKey`. Header cells with `aria-sort` and a button when `sortable`. Wrapper `overflow-x-auto rounded-xl border`; rows `hover:bg-neutral-50`. `DataTable` is rewritten on top of it with unchanged props. |
| `Tabs` | `tabs: [{id, label, content}]`, controlled or uncontrolled. `tablist`, `tab`, `tabpanel`, roving `tabIndex`, Left/Right/Home/End keys, cyclic. |
| `Toast` | `ToastProvider`, `useToast()` returning `{ notify, success, error, info, dismiss }`. State is `toastReducer` (below). A `ToastRegion` renders top-right (`fixed top-4 right-4 z-50`), each toast with `role="status"` (success, info) or `role="alert"` (error), a dismiss `IconButton` labelled `Dismiss notification`, a 5000 ms timer paused on hover and focus-within. Entrance animation uses `motion-safe:`. |
| `Skeleton`, `EmptyState`, `StatCard`, `PageHeader` | Moved into `ui/`; old paths re-export. `StatCard` gains optional `icon` and `trend`. `PageHeader` also calls `useDocumentTitle(title)`. |

Toast reducer (`components/ui/toastReducer.js`):

```js
export const MAX_TOASTS = 4
export const TOAST_DURATION_MS = 5000
// state: Toast[] ordered oldest -> newest, Toast = { id, type, message }
toastReducer(state, { type: 'ADD', toast })     // append, then keep the last MAX_TOASTS
toastReducer(state, { type: 'DISMISS', id })    // remove only the toast with that id
```

### Data list (`src/utils/listQuery.js`, `src/components/DataList.jsx`)

Pure functions:

```js
export const DEFAULT_PAGE_SIZE = 10
export function rowSearchText(row, columns)         // joins searchValue(row) ?? String(row[col.key] ?? '') for each column not marked searchable:false
export function filterRows(rows, columns, query)    // case-insensitive substring; trimmed empty query returns rows
export function toggleSort(sort, key)               // null -> {key,dir:'asc'} -> {key,dir:'desc'} -> null; a different key starts at asc
export function sortRows(rows, columns, sort)       // stable; numeric columns by Number, text by localeCompare case-insensitive; null sort returns input order
export function pageCount(total, size)              // max(1, ceil(total / size))
export function clampPage(page, total, size)        // within [1, pageCount]
export function paginate(rows, page, size)          // slice for the clamped page
export function listQueryReducer(state, action)     // state { query, sort, page }; SEARCH sets query and page 1; SORT toggles and keeps page; PAGE sets clamped page
```

`DataList` props: `columns` (`{ key, header, sortable, type: 'text' | 'number', render, searchValue, sortValue, mobileLabel }`), `data`, `emptyMessage`, `pageSize = 10`, `searchLabel`, `searchable = true`, `getRowKey`. It renders a toolbar (search `Input` with a `Search` icon and `aria-label`), then either `Table` (at 640 px and above) or `CardList` (below), then pagination (`Previous`, `Page X of Y`, `Next`) only when the filtered count exceeds `pageSize`. Status columns use `render: (row) => <StatusBadge status={...} />`. A search with no match renders `EmptyState` with `No results match "<query>".`

### App shell

- `config/sidebarIcons.js` maps each existing sidebar path to a `lucide-react` icon. `config/sidebarItems.js` is not edited; `PORTAL_NAMES` (`Student Portal`, `Faculty Portal`, `Hostel Portal`) and `pageTitleFor(role, pathname)` live in `utils/pageTitle.js`, which reads `sidebarItemsFor`.
- `Sidebar` props: `title`, `items`, `onNavigate`, `variant`, `id`, new `collapsed`, `onToggleCollapse`, `showCollapse`. Top section shows the logo mark (`GraduationCap` icon in a `bg-primary-600` tile) and portal name (hidden when collapsed, kept as `sr-only`). Active link keeps `bg-primary-50 text-primary-700` plus `dark:bg-primary-900 dark:text-primary-100` and `aria-current="page"` from `NavLink`. Collapsed width `w-16`, expanded `w-64`; each link has `title` and an accessible name.
- `useSidebarCollapsed()` stores the boolean in `localStorage` key `cms-sidebar-collapsed` through `safeStorage` helpers (`readBoolean`, `writeBoolean`); invalid or missing values read as `false`.
- `Navbar` becomes the Top_Bar: menu `IconButton` (below `lg`), current page title as a `<p>` (not an `h1`), `ThemeToggle` (`IconButton` with `Sun`/`Moon`, label `Switch to dark theme` or `Switch to light theme`), and `UserMenu`.
- `UserMenu` (`components/UserMenu.jsx`): avatar button with `aria-haspopup="menu"`, `aria-expanded`, label `User menu: <name>`. The menu shows name, email, `Badge` role label and a `Logout` item (`role="menuitem"`). Escape and outside click close it. Logout calls the existing `logout` and `navigate('/login', { replace: true })`. `utils/identity.js` exports `displayNameFromEmail(email)` and `initialsFromName(name)`.
- `PortalShell` adds a skip link (`href="#main-content"`, `sr-only focus:not-sr-only`), `<main id="main-content" tabIndex={-1}>`, the collapsible sidebar, and renders `AssistantWidget` for `student` and `faculty` unless the path ends with `/assistant`. Drawer behavior from `useDrawer` is unchanged.

### Login (`pages/auth/Login.jsx`)

Split screen: `grid min-h-screen lg:grid-cols-2`. Left (`hidden lg:flex`) Brand_Panel with logo, product name, three portal blurbs on a `bg-primary-700` surface. Right: form column with the logo shown below `lg`. `utils/validateLogin.js` exports `validateLogin({ email, password })` returning `{ email?: string, password?: string }`. Email regex is the simple `/^[^\s@]+@[^\s@]+\.[^\s@]+$/` on the trimmed value. The form uses `noValidate`, shows field errors through `Input error`, and does not call `login` while errors exist. The password `Input` gets a trailing `IconButton` (`Eye`/`EyeOff`, label `Show password`/`Hide password`, `aria-pressed`). Pending state uses the existing `SubmitButton` (`Signing in...`). Error text: `login` rejects with an `Error` whose message `AuthContext` builds from the backend `detail`. The backend returns `Invalid email or password` for wrong credentials, so `utils/loginError.js` (`loginErrorMessage(message)`) maps that message to `Incorrect email or password. Please try again.`, maps `Unable to reach the server.` to `Unable to reach the server. Check your connection and try again.`, and passes any other message through unchanged. `AuthContext` is not edited.

### Dashboards

- `utils/dashboardData.js`: `recentAnnouncements(list, limit = 5)`, `percentageTrend(courses)` (returns `null` unless at least two finite percentages), `bedOccupancy(rooms)` (counts beds by `status`, returns `{ occupied, available, unavailable, total }` or `null` when no beds).
- `config/quickActions.js`: per-role arrays `{ label, path, icon }` whose paths are existing sidebar paths.
- Student Dashboard: Stat_Cards get icons; adds `AttendanceChart` (per-course percentages already in `/students/me/dashboard` or `/students/me/attendance`; the dashboard reuses fields it already receives and skips the chart when none), a line chart `Percentage trend by course` from the results response only when `percentageTrend` is non-null, announcements list limited to 5, and Quick_Actions. The trend and attendance charts use `useApiResource` calls to existing endpoints (`/students/me/results`, `/students/me/attendance`), the same URLs the pages already use.
- Faculty Dashboard: Stat_Cards with icons, bar chart of recent attendance counts per course from `recent_attendance`, Quick_Actions.
- Hostel Dashboard: Stat_Cards with icons, `OccupancyChart` (donut using `PieChart`) from `/hostel/rooms`, Quick_Actions.
- `charts/chartColors.js` becomes `getChartColors(theme)` built from `palette` and `darkPalette`. Chart components call `useTheme()`; the default export remains the light colors for compatibility.

### Assistant widget

- `components/AssistantWidget.jsx`: fixed `bottom-4 right-4 z-40` button (`MessageCircle`), `aria-label="Open AI assistant"` (`Close` when open), `aria-expanded`, `aria-controls="assistant-panel"`. The panel is `fixed inset-x-0 bottom-0 sm:inset-x-auto sm:bottom-20 sm:right-4 sm:w-96` and fills the width at Mobile_Width. Escape closes it and returns focus to the button.
- `ChatAssistant` gains optional props `variant: 'page' | 'panel'`, `autoFocus`, `onClose`. Existing props, request (`api.post('/ai/ask', { question })`), 500-character limit, messages and tests stay. Changes: message list gets `role="log"`, user and assistant bubbles get avatars and `rounded-2xl`, the loading row becomes `TypingIndicator` (three dots with `motion-safe:animate-bounce`, `role="status"`, hidden text `Assistant is thinking...`), suggestions render as chips above the input only when the conversation is empty or always for the page variant (page keeps current behavior), and a `Clear conversation` `IconButton` (`Trash2`) empties messages.
- `config/assistantSuggestions.js` exports `ASSISTANT_SUGGESTIONS` per role (at least three each), reused by the Assistant pages and the widget.

### 404 and metadata

- `pages/NotFound.jsx`: one `h1` (`Page not found`), explanation, `Button`-styled `Link` to `dashboardPathFor(role)` when signed in or `/login`.
- `App.jsx`: add `<Route path="/" element={<Home />} />` and change the last route to `<Route path="*" element={<NotFound />} />`.
- `hooks/useDocumentTitle.js` and `utils/documentTitle.js` (`formatDocumentTitle(title)` returns `"<title> | University CMS"`, or `University CMS` for a blank title). Called by `PageHeader`, `Login`, `NoPortal` and `NotFound`.
- `frontend/public/favicon.svg` (graduation-cap mark), linked from `index.html` with `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />`. `index.html` adds `description`, `theme-color`, `og:title`, `og:description` and the first-paint theme script. The `theme-color` value equals `palette.primary[600]`; `findHardcodedColors` is not applied to `<meta name="theme-color">` lines, and a test asserts the value equals the palette token.

### Accessibility and responsive rules (replacing the missing steering file)

- Targets of at least 40 by 40 px (`min-h-10 min-w-10`) on every shared interactive control.
- `focus-visible:ring-2 ring-primary-600 ring-offset-2`, with `dark:ring-offset-neutral-50` so the offset matches the dark page (variable-backed, no literal).
- Landmarks `header`, `nav[aria-label]`, `main`, skip link first in the tab order.
- Reduced motion: existing global `prefers-reduced-motion` rule extended to `.animate-bounce`; drawer and toast use `motion-reduce:transition-none` or `motion-safe:` prefixes; recharts `isAnimationActive` follows `usePrefersReducedMotion()`.
- Breakpoints: Mobile below 640, Tablet 640 to 1023, Desktop 1024 and above (Tailwind `sm`, `lg`).

## Data Models

No backend or API model changes. Frontend-only shapes:

```js
Theme        = 'light' | 'dark'
Toast        = { id: string, type: 'success'|'error'|'info', message: string }
SortState    = null | { key: string, dir: 'asc'|'desc' }
ListQuery    = { query: string, sort: SortState, page: number }
Column       = { key, header, sortable?, type?: 'text'|'number', render?, searchValue?, sortValue?, mobileLabel? }
Occupancy    = { occupied: number, available: number, unavailable: number, total: number }
QuickAction  = { label: string, path: string, icon: LucideIcon }
```

`localStorage` keys: `cms-theme` (`light` or `dark`), `cms-sidebar-collapsed` (`true` or `false`). Existing `TOKEN_KEY` and `USER_KEY` are untouched.

## Error Handling

- `localStorage` read or write failures (private mode, quota) are caught in `safeStorage` and `theme.js`; the app falls back to defaults and keeps working.
- A stored theme or collapse value that is not valid is ignored.
- Login: field errors block the request. Network failure and wrong credentials show different `role="alert"` text. The entered values are kept on failure.
- Forms: a failed request shows an error toast with the existing `getErrorMessage` text and keeps the form values. A successful request shows a success toast and keeps the existing `reload` behavior.
- `ResourceState` error behavior is unchanged (friendly message, retry, 401 handled by the Axios interceptor).
- Charts with no data render `EmptyState`. Builders return `null` when the data cannot support the chart, and the chart is omitted.
- `useToast` and `useTheme` outside their providers use no-op fallbacks instead of throwing.

## Testing Strategy

Test runner: Vitest with Testing Library (existing). Property tests use `fast-check` (already installed) with `numRuns: 100`, one test per property, each tagged `Feature: ui-polish, Property N: <title>`.

- **Property tests** (pure logic): Properties 1 to 20 below.
- **Component example tests**: Button, Badge, Modal, Table, Tabs, Toast, Skeleton, EmptyState, StatCard, PageHeader (render, interaction, ARIA attributes); `UserMenu`; `Sidebar` collapse; `PortalShell` (skip link, widget visibility per role and route, title); `Login` (validation, show/hide, pending, wrong credentials, network error); `AssistantWidget` (open, close, suggestion, typing indicator, clear, error); `NotFound` at an unmatched path; `DataList` mobile and desktop layouts with a mocked `matchMedia`.
- **Smoke tests**: `index.html` meta tags and favicon link, first-paint script equals `resolveInitialTheme`, `package.json` has no new dependency, `tailwind.config.js` has `darkMode: 'class'`, reduced-motion rules, class contracts for touch targets and focus rings.
- **Integration and preservation**: the existing `apiPreservation`, `pageStates`, `auth` and `navigationAndRequestStates` tests must pass after the updates listed in Assumptions. The design-rule scan test extends to forbid `bg-white` and to confirm no hardcoded colors outside `tailwind.config.js` and the allowed `theme-color` meta tag.
- **Manual checks**: horizontal overflow from 320 to 1920 px, visual quality of both themes, keyboard-only walkthrough, drawer and modal focus behavior in a real browser.
- Commands run in `frontend`: `npm test -- --run` and `npm run build`. Backend is not touched, so backend tests stay as they are.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system. Properties bridge human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Initial theme resolution

For any stored value (valid, invalid string or absent), any system preference and any storage that may throw, `resolveInitialTheme` returns the stored value when it is `light` or `dark`, and otherwise returns the system preference; it never throws.

**Validates: Requirements 2.4, 2.5, 2.6, 2.7**

### Property 2: Theme toggle round trip and persistence

For any starting theme, one toggle yields the other theme with the `dark` class on the root element matching it and the same value stored under `cms-theme`, and two toggles return to the starting theme and stored value.

**Validates: Requirements 2.3**

### Property 3: Token pairs meet AA contrast in both themes

For every listed text and background token pair in Light_Theme and Dark_Theme (resolved from `palette` and `darkPalette`), the contrast ratio is at least 4.5, or at least 3 when the pair is marked `large`.

**Validates: Requirements 2.8, 11.2, 12.8**

### Property 4: Dismissing a toast removes only that toast

For any list of toasts and any id in the list, `DISMISS` returns the list without that toast, with all other toasts unchanged and in the same order; for an id not in the list the list is unchanged.

**Validates: Requirements 5.5**

### Property 5: Toast list is capped at four, keeping the newest

For any sequence of `ADD` actions, the resulting list has at most 4 toasts and equals the last 4 added toasts in order.

**Validates: Requirements 5.6**

### Property 6: Tabs keyboard navigation

For any number of tabs (at least 2) and any starting active index, ArrowRight moves the active tab to the next index, wrapping from last to first, ArrowLeft moves to the previous index, wrapping from first to last, and exactly one tab has `aria-selected="true"` after each key.

**Validates: Requirements 1.7**

### Property 7: Badge renders its label with its tone

For any tone among `neutral`, `primary`, `success`, `warning`, `danger` and any non-empty label, the rendered Badge contains the label text and the class set for that tone.

**Validates: Requirements 1.6**

### Property 8: Search returns exactly the matching rows

For any rows, columns and query, `filterRows` returns exactly the rows whose searchable text contains the query case-insensitively, in the original order; a blank query returns all rows.

**Validates: Requirements 8.1**

### Property 9: Query state invariants

For any sequence of `SEARCH`, `SORT` and `PAGE` actions on any row count, a `SEARCH` action sets the page to 1, and the page is always within 1 and `pageCount`.

**Validates: Requirements 8.2, 8.8**

### Property 10: Sort cycle

For any column key, applying `toggleSort` three times from the unsorted state yields `asc`, `desc` and unsorted again, and applying it to a different key starts that key at `asc`.

**Validates: Requirements 8.4**

### Property 11: Sorting orders correctly and keeps all rows

For any rows, a sortable column and direction, `sortRows` returns a permutation of the input ordered by numeric value for number columns and by case-insensitive text for text columns, and the descending result is the reverse key order of the ascending result.

**Validates: Requirements 8.6**

### Property 12: Pagination slices and counts

For any row count and page size 10, `paginate` returns at most 10 rows, the pages concatenated in order equal the input, `pageCount` equals `max(1, ceil(n / 10))`, and pagination controls are required exactly when `n` is greater than 10.

**Validates: Requirements 8.7**

### Property 13: Login validation matches the reference predicate

For any email and password strings, `validateLogin` reports an email error exactly when the trimmed email is empty or does not match the email pattern, and a password error exactly when the password is empty.

**Validates: Requirements 4.6, 4.7, 4.8**

### Property 14: Top bar title equals the sidebar label

For every role and every sidebar item path, `pageTitleFor(role, path)` returns that item's label.

**Validates: Requirements 3.4**

### Property 15: Document title format

For any non-blank page title, `formatDocumentTitle` returns the title trimmed followed by ` | University CMS`; for a blank title it returns `University CMS`.

**Validates: Requirements 11.5**

### Property 16: Identity derivation

For any email string, `displayNameFromEmail` returns a non-empty string and `initialsFromName` of it returns 1 to 2 uppercase characters.

**Validates: Requirements 3.5**

### Property 17: Sidebar collapse persistence round trip

For any boolean, writing the collapse state and reading it back returns the same boolean; for any stored value other than `true` or `false`, or a throwing storage, reading returns `false`.

**Validates: Requirements 3.10**

### Property 18: Recent announcements limit

For any list of announcements, `recentAnnouncements` returns the first `min(n, 5)` items in the given order.

**Validates: Requirements 7.3**

### Property 19: Percentage trend series

For any list of courses, `percentageTrend` returns `null` when fewer than two courses have a finite percentage, and otherwise returns exactly the finite percentages in the original order.

**Validates: Requirements 7.4, 7.8**

### Property 20: Bed occupancy counts

For any rooms with beds of statuses `available`, `occupied` or `unavailable`, `bedOccupancy` returns counts per status whose sum equals the total number of beds, and returns `null` when there are no beds.

**Validates: Requirements 7.5, 7.8**

### Property 21: Quick actions point to allowed routes

For every role with a portal and every quick action of that role, the action path is one of that role's sidebar item paths, and each role has at least two quick actions.

**Validates: Requirements 7.7**
