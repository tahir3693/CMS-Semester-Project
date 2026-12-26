# Design Document: UI Redesign

## Overview

This design restyles the University CMS Frontend into one consistent, accessible and responsive visual system. It covers the login page and all pages of the student, faculty and hostel portals. It is a presentation-only change: API calls, authentication, routes, role guards and business logic stay as they are (Requirements 9.1, 9.2).

The approach has four parts:

1. **Tokens first.** Every color, font, radius and shadow is defined once in `frontend/tailwind.config.js`. Components reference token class names only. A scanner test fails the build on any hardcoded color.
2. **Restyle the existing shared components in place**, keeping exported names, props and callback signatures. `ResourceState`, `EmptyState`, `SubmitButton`, `PortalShell` and `Sidebar` from the `final-polish` spec are extended with optional props, not replaced.
3. **Add a small set of new shared components** (`Button`, `IconButton`, `Input`, `Select`, `Textarea`, `Card`, `PageHeader`, `Skeleton`, `ChartCard`) so pages stop duplicating markup.
4. **Make rules testable as pure functions** (color scanner, contrast ratio, drawer reducer, chart data helpers). These carry the property-based tests. Visual layout is checked by example and smoke tests, and by manual browser review.

### Current state found in the repository

- `tailwind.config.js` has an empty `theme.extend`; `index.css` has only the three Tailwind directives.
- `PortalShell` switches layout at the `md` breakpoint (768 px). The requirements and the approved defaults require 1024 px, so the switch moves to `lg`.
- `ResourceState` renders a plain `Loading...` text with a spinner and has no skeleton, icon or `aria-busy`.
- `StatusBadge` uses raw Tailwind palette colors (yellow, teal, blue, orange) that do not map to the semantic palette.
- Pages use inconsistent headings (for example `faculty/Marks.jsx` renders an `h2`), raw `<input>`/`<select>` elements and `rounded border` styles.
- `package.json` has no `lucide-react`, `recharts` or property-based testing library.

### Design decisions

| Decision | Choice | Rationale |
|---|---|---|
| Drawer breakpoint | `lg` (1024 px) | Approved default; matches Tailwind's built-in `lg`, so no custom screen. |
| Font loading | Google Fonts `<link>` in `index.html` | Approved default; no font package, satisfies Requirement 1.6. |
| Charts | `recharts` wherever attendance or marks data is already shown | Approved default; Requirement 8. |
| Icons | `lucide-react` | Requirement 1.2. Tree-shakeable named imports. |
| Color values for charts | `tailwindcss/resolveConfig` in `lib/chartColors.js` | Single source of truth (Requirement 2.9). |
| Property-based tests | `fast-check` as a `devDependency` | Test-only. Requirement 1.5 restricts UI, component, styling and icon packages, which a test library is not. Flagged for review below. |
| Test files and the color scanner | Scanner skips `*.test.js` and `*.test.jsx` | Property tests generate color literals as input data and would flag themselves. Flagged for review below. |
| Component API changes | Only optional props added | Preserves Requirement 4.1 and 9.5; existing tests keep passing. |

### Items for the user to confirm

- Requirement 10.1 says the scanner covers every `.js` and `.jsx` file under `frontend/src`. This design excludes test files, for the reason above. Confirm or ask for a different approach (for example, building literals at runtime in test files).
- `fast-check` is added as a dev dependency for property-based tests.

## Architecture

```mermaid
graph TD
    TW[tailwind.config.js<br/>tokens: colors, font, shadows] --> CSS[index.css<br/>base styles via @apply]
    TW --> CC[lib/chartColors.js<br/>resolveConfig]
    HTML[index.html<br/>Inter link] --> CSS

    subgraph Shared UI
        UI[components/ui<br/>Button IconButton Input Select Textarea Card]
        PH[PageHeader]
        SK[Skeleton]
        RS[ResourceState]
        ES[EmptyState]
        SB[StatusBadge]
        DT[DataTable]
        CH[charts/ChartCard<br/>AttendanceChart MarksChart]
    end

    TW --> UI
    UI --> Pages
    PH --> Pages
    RS --> Pages
    CH --> Pages
    RS --> SK
    RS --> ES
    CC --> CH

    subgraph Layout
        PS[PortalShell] --> NB[Navbar]
        PS --> SD[Sidebar]
        PS --> UD[hooks/useDrawer<br/>drawerReducer]
    end

    PS --> Pages[Pages: auth, student, faculty, hostel]

    subgraph Pure helpers tested by properties
        DR[utils/designRules.js<br/>color + spacing scanner, dependency check]
        CT[utils/contrast.js]
        CD[utils/chartData.js]
        DRV[hooks/drawerReducer.js]
    end
```

### New and changed files

| Path | Status | Purpose |
|---|---|---|
| `frontend/tailwind.config.js` | changed | Design tokens. |
| `frontend/index.html` | changed | Inter `<link>` with `preconnect`. |
| `frontend/src/index.css` | changed | Base font, text and background through `@apply`, reduced-motion rules. |
| `frontend/src/lib/chartColors.js` | new | Resolved token colors for recharts. |
| `frontend/src/components/ui/{Button,IconButton,Input,Select,Textarea,Card}.jsx` | new | Shared primitives. |
| `frontend/src/components/{PageHeader,Skeleton}.jsx` | new | Page title and skeleton blocks. |
| `frontend/src/components/charts/{ChartCard,AttendanceChart,MarksChart}.jsx` | new | Chart wrappers. |
| `frontend/src/hooks/{drawerReducer.js,useDrawer.js}` | new | Drawer state logic. |
| `frontend/src/utils/{designRules,contrast,chartData}.js` | new | Pure helpers. |
| `frontend/src/design/contrastPairs.js` | new | List of text/background token pairs used in the app. |
| `Navbar`, `Sidebar`, `PortalShell`, `DashboardCard`, `StatCard`, `DataTable`, `StatusBadge`, `SubmitButton`, `ResourceState`, `EmptyState`, `CourseSelect`, `ChatAssistant` | changed | Restyled; same exports and props. |
| All files under `pages/` | changed | Use `PageHeader`, `ResourceState`, shared primitives and `Card`. |

Files in the Protected_Surface (`services/api.js`, `context/AuthContext.jsx`, `ProtectedRoute.jsx`, `App.jsx`, `config/` paths and roles, page data hooks) are not edited, except that page files that call `api` directly keep those calls byte-for-byte.

## Design Tokens: `tailwind.config.js`

Hex values below are the standard Tailwind v3 indigo, slate, green, amber and red scales. This file is the only place color literals are allowed. The semantic scales include 800 and 900 steps beyond the required minimum, because badge text on a 100 background needs the 800 step to reach AA contrast.

```js
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#eef2ff', 100: '#e0e7ff', 200: '#c7d2fe', 300: '#a5b4fc',
          400: '#818cf8', 500: '#6366f1', 600: '#4f46e5', 700: '#4338ca',
          800: '#3730a3', 900: '#312e81',
        },
        neutral: {
          50: '#f8fafc', 100: '#f1f5f9', 200: '#e2e8f0', 300: '#cbd5e1',
          400: '#94a3b8', 500: '#64748b', 600: '#475569', 700: '#334155',
          800: '#1e293b', 900: '#0f172a',
        },
        success: {
          50: '#f0fdf4', 100: '#dcfce7', 500: '#22c55e', 600: '#16a34a',
          700: '#15803d', 800: '#166534', 900: '#14532d',
        },
        warning: {
          50: '#fffbeb', 100: '#fef3c7', 500: '#f59e0b', 600: '#d97706',
          700: '#b45309', 800: '#92400e', 900: '#78350f',
        },
        danger: {
          50: '#fef2f2', 100: '#fee2e2', 500: '#ef4444', 600: '#dc2626',
          700: '#b91c1c', 800: '#991b1b', 900: '#7f1d1d',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px 0 rgb(15 23 42 / 0.05), 0 1px 3px 0 rgb(15 23 42 / 0.08)',
        raised: '0 4px 6px -1px rgb(15 23 42 / 0.08), 0 2px 4px -2px rgb(15 23 42 / 0.06)',
      },
      transitionProperty: { drawer: 'transform, visibility' },
    },
  },
  plugins: [],
}
```

Notes:

- The palette is named `neutral` rather than overriding Tailwind's `slate` so that `slate-*` classes become unavailable by convention. A scanner rule (see Testing Strategy) flags any use of default palette names (`gray-`, `slate-`, `indigo-`, `red-`, `green-`, `yellow-`, `amber-`, `blue-`, `teal-`, `orange-`) as a color class, so only `primary`, `neutral`, `success`, `warning`, `danger`, `white` and `transparent` remain in use.
- `rgb(15 23 42 / 0.05)` inside `boxShadow` lives in the config, the one allowed location.
- Because `colors` is under `extend`, `white`, `transparent` and `current` stay available.

### Base styles: `index.css`

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

@layer base {
  html { @apply font-sans; }
  body { @apply bg-neutral-50 text-neutral-900 text-base antialiased; }
  h1 { @apply text-2xl font-semibold text-neutral-900; }
  :focus-visible { @apply outline-none ring-2 ring-primary-600 ring-offset-2; }
}

@media (prefers-reduced-motion: reduce) {
  .animate-pulse, .animate-spin { animation: none; }
}
```

The global `:focus-visible` rule is the fallback for Requirement 7.2: no element loses its outline without a replacement. Shared components also set explicit `focus-visible:ring-*` classes so the behavior is testable at the class level.

### Inter font: `index.html`

```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap" rel="stylesheet" />
```

`display=swap` shows the fallback stack immediately, so the font load never blocks text. Weights 400, 500 and 600 cover the type scale in Requirement 3.7.

### Type, shape and spacing conventions

| Element | Classes |
|---|---|
| Page_Title (`h1`) | `text-2xl font-semibold text-neutral-900` |
| Section heading | `text-lg font-semibold text-neutral-900` |
| Table cell, form label | `text-sm` |
| Body text | `text-base text-neutral-700` |
| Card | `rounded-xl border border-neutral-200 bg-white shadow-card p-4 sm:p-6` |
| Page container | `space-y-6` (24 px between major sections) |
| Card grid | `grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4` |

Spacing uses only default Tailwind steps (multiples of 4 px). Arbitrary values such as `p-[13px]` are not allowed.

## Components and Interfaces

All components below are function components with default exports. "Existing" components keep their current props; only additions are listed.

### Shared primitives (`components/ui/`)

```ts
// Button.jsx
type ButtonProps = {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost'  // default 'primary'
  size?: 'md' | 'sm'                                       // default 'md'
  type?: 'button' | 'submit' | 'reset'                     // default 'button'
  loading?: boolean                                        // shows Loader2 spinner, sets aria-busy, disables
  leftIcon?: LucideIcon
} & React.ButtonHTMLAttributes<HTMLButtonElement>

// IconButton.jsx  (icon-only; aria-label is mandatory)
type IconButtonProps = {
  icon: LucideIcon
  label: string                 // becomes aria-label; required, non-empty
  variant?: 'ghost' | 'secondary'
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'children'>

// Input.jsx / Select.jsx / Textarea.jsx
type FieldProps = {
  id?: string                   // generated with useId() when omitted
  label?: string                // visible <label htmlFor=id>
  error?: string                // renders message, sets aria-invalid + aria-describedby
  hint?: string                 // helper text, also referenced by aria-describedby
  ariaLabel?: string            // only when no visible label fits the design
} & React.InputHTMLAttributes<HTMLInputElement>   // or Select / Textarea attributes

// Card.jsx
type CardProps = {
  as?: React.ElementType        // default 'section'
  title?: string                // renders <h2 className="text-lg font-semibold">
  actions?: React.ReactNode
  className?: string            // merged after base classes; may not remove the base surface
  children: React.ReactNode
}
```

Class contract (verified by Property 15):

- `Button` and `IconButton`: `min-h-10 min-w-10` (40 px touch target), a radius of `rounded-lg`, and `focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2`.
- `Input`, `Select`, `Textarea`: `min-h-10 rounded-lg border border-neutral-300 text-sm`, the same focus classes, and `border-danger-600` when `error` is set.
- `Card`: always includes `rounded-xl border border-neutral-200 shadow-card`.
- `Button` variants: `primary` is `bg-primary-600 text-white hover:bg-primary-700`; `secondary` is `bg-white text-neutral-700 border border-neutral-300 hover:bg-neutral-50`; `danger` is `bg-danger-600 text-white hover:bg-danger-700`; `ghost` is `text-neutral-700 hover:bg-neutral-100`.

`SubmitButton` (existing, props unchanged) is reimplemented as a thin wrapper over `Button variant="primary"`, passing its pending state as `loading`. It keeps its pending label text.

### Layout components

```ts
// PageHeader.jsx (new): the only place an h1 is rendered for a page
type PageHeaderProps = {
  title: string                 // must equal the Sidebar label for the route
  description?: string
  actions?: React.ReactNode
}
// renders <header className="flex flex-wrap items-start justify-between gap-4">
//   <div><h1>{title}</h1>{description && <p>}</div>{actions}
// </header>

// Navbar (existing; props unchanged, adds one prop)
type NavbarProps = { onMenuClick?: () => void; menuOpen?: boolean; menuControlsId?: string }
// Renders <header>. The menu IconButton (Menu icon, aria-label "Menu"/"Close menu") shows below lg only.
// The Navbar renders no h1; the brand text is a <p>/<span>.

// Sidebar (existing: { title, items, onNavigate }; adds optional props)
type SidebarProps = {
  title?: string
  items: { label: string; path: string }[]
  onNavigate?: () => void
  variant?: 'static' | 'drawer'   // default 'static'
  id?: string
}
// Renders <aside> containing <nav aria-label="Portal navigation">.
// Active link: bg-primary-50 text-primary-700 font-semibold. Link: min-h-10, rounded-lg, focus ring.
```

Existing tests that look up the menu button by its current text (`Menu`, `Close menu`) must keep working, so the accessible names remain `Menu` (closed) and `Close menu` (open), now supplied through `aria-label`. This is verified when the existing tests run in the implementation phase.

### Existing components: restyle notes

| Component | Change (props unchanged unless stated) |
|---|---|
| `DashboardCard` | Delegates to `Card`. |
| `StatCard` | `Card` with a large number (`text-2xl font-semibold`) and a `text-sm text-neutral-600` label. |
| `DataTable` | Wrapper `overflow-x-auto rounded-xl border border-neutral-200`; header `bg-neutral-50 text-sm font-medium text-neutral-600`; `divide-y divide-neutral-200`; row `hover:bg-neutral-50`. |
| `StatusBadge` | See mapping below. |
| `CourseSelect` | Uses shared `Select`. |
| `ChatAssistant` | User bubble `bg-primary-600 text-white`, assistant bubble `bg-neutral-100 text-neutral-900`, input and send button from shared primitives, send button gets an icon. |
| `EmptyState` | Adds optional props `icon` (default `Inbox`) and `action` (`{ label, onClick }`). Message stays `No {itemName} yet.`. |
| `ResourceState` | Adds optional props `skeleton`, `emptyIcon`, `emptyAction`. See page-state pattern. |

### StatusBadge mapping

```js
const STATUS_TONE = {
  approved: 'success', resolved: 'success', present: 'success', Normal: 'success',
  pending: 'warning', in_progress: 'warning', leave: 'warning', 'Needs Attention': 'warning',
  rejected: 'danger', open: 'danger', absent: 'danger', 'At Risk': 'danger',
}
const TONE_CLASS = {
  success: 'bg-success-100 text-success-800',
  warning: 'bg-warning-100 text-warning-800',
  danger:  'bg-danger-100 text-danger-800',
  neutral: 'bg-neutral-100 text-neutral-700',  // fallback for unknown statuses
}
export function toneForStatus(status) { return STATUS_TONE[status] ?? 'neutral' }
```

The badge keeps `rounded-full`, its text label and `data-status`. The extra statuses `Normal`, `Needs Attention` and `At Risk` (used by faculty insights) are mapped to the same three tones. Previously `open` was blue and `resolved` teal; Requirement 4.2 moves them to danger and success respectively. `toneForStatus` is exported so it can be tested without rendering.

## Page-State Pattern

Every page that fetches data follows one structure, so the title, loading, empty and error states look and behave the same everywhere.

```jsx
export default function Attendance() {
  const { data, loading, error, reload } = useApiResource('/students/me/attendance')   // unchanged hook and URL
  const rows = data?.courses ?? []
  return (
    <div className="space-y-6">
      <PageHeader title="Attendance" />                       {/* outside ResourceState: visible while loading */}
      <ResourceState
        loading={loading}
        error={error}
        onRetry={reload}
        empty={!loading && !error && rows.length === 0}
        emptyTitle="attendance records"
        skeleton="cards-table"                                 {/* layout hint, see below */}
      >
        {/* stat cards, ChartCard, DataTable */}
      </ResourceState>
    </div>
  )
}
```

Rules:

1. `PageHeader` is a direct child of the page container, outside `ResourceState`. The single `h1` therefore exists in the loading, empty and error states (Requirements 5.1, 10.3).
2. `PageHeader title` equals the Sidebar label of the route (Requirement 5.2). The existing `config/sidebarItems` is the reference; the page-list test compares the two.
3. Pages that fetch through `useApiResource` pass its `{ loading, error, reload }` to `ResourceState`. Pages that call `api` directly (for example `faculty/Marks.jsx`) keep their own request code and pass the equivalent state values.
4. Form-only pages (login, hostel application) use `skeleton="form"` where they load existing data first, and otherwise render directly.

### `ResourceState` rendering

| State | Output |
|---|---|
| `loading` | `<div role="status" aria-busy="true">` containing a `Skeleton` layout and `<span className="sr-only">Loading...</span>`. |
| `error`, kind `unauthorized` | `null` (unchanged: the Axios interceptor handles the redirect). |
| `error`, kind `forbidden` | `role="alert"` warning panel with a `ShieldAlert` icon and the message. No retry. |
| `error`, kind `network`, `server`, `unknown` | `role="alert"` danger panel with an `AlertTriangle` icon, the friendly message and a `Button` labelled `Retry`. |
| `error`, other kinds (404, 422) | `role="alert"` panel with message, no retry. |
| `empty` | `EmptyState` with `itemName=emptyTitle`, `hint=emptyHint`, `icon=emptyIcon`, `action=emptyAction`. |
| otherwise | `children`. |

Message selection comes from the existing `getErrorMessage` and is not modified, which preserves `final-polish` Requirement 6 criteria 7 to 11 (Requirement 5.7). The text `Loading...` stays in the DOM, now visually hidden, so existing tests that query it still pass (Requirement 9.5).

### Skeleton variants

`skeleton` accepts `'cards' | 'table' | 'list' | 'form' | 'cards-table'` (default `'list'`). `Skeleton.jsx` exports small blocks (`SkeletonBlock`, `SkeletonCards`, `SkeletonTable`, `SkeletonList`, `SkeletonForm`) built from `animate-pulse rounded-lg bg-neutral-200 motion-reduce:animate-none` divs. All are `aria-hidden="true"`; the announcement comes from the status wrapper.

## Drawer Behavior

Below 1024 px the Sidebar is a Drawer; at 1024 px and above it is a persistent column.

### State logic

Pure reducer in `hooks/drawerReducer.js`:

```js
export const initialDrawerState = { open: false }

// events: 'TOGGLE' | 'OPEN' | 'CLOSE' | 'ESCAPE' | 'BACKDROP' | 'NAVIGATE' | 'RESIZE_DESKTOP'
export function drawerReducer(state, event) {
  switch (event) {
    case 'TOGGLE':         return { open: !state.open }
    case 'OPEN':           return { open: true }
    case 'CLOSE':
    case 'ESCAPE':
    case 'BACKDROP':
    case 'NAVIGATE':
    case 'RESIZE_DESKTOP': return { open: false }
    default:               return state
  }
}
```

`useDrawer()` wraps `useReducer` and returns `{ open, toggle, close, menuButtonRef, drawerRef }`. It also registers side effects:

- **Escape.** While open, a `keydown` listener on `document` dispatches `ESCAPE`.
- **Desktop resize.** A `matchMedia('(min-width: 1024px)')` listener dispatches `RESIZE_DESKTOP`, so the scroll lock and backdrop cannot survive a rotation or window resize to desktop.
- **Scroll lock.** While open, `document.body.classList` gets `overflow-hidden`; the class is removed on close and on unmount (Requirement 6.6).
- **Focus.** On open, focus moves to the first focusable element inside the drawer. On close, focus returns to `menuButtonRef`. Tab and Shift+Tab are wrapped inside the drawer while it is open (simple first/last focusable loop).

### Markup and classes (`PortalShell`)

```jsx
<div className="flex min-h-screen flex-col">
  <Navbar onMenuClick={toggle} menuOpen={open} menuControlsId="portal-sidebar" />
  <div className="flex flex-1">
    {open && <div className="fixed inset-0 z-30 bg-neutral-900/50 lg:hidden" onClick={close} aria-hidden="true" />}
    <div id="portal-sidebar" ref={drawerRef}
         className={`fixed inset-y-0 left-0 z-40 w-64 transition-drawer duration-200 motion-reduce:transition-none
                     lg:static lg:z-auto lg:translate-x-0 lg:visible
                     ${open ? 'translate-x-0 visible' : '-translate-x-full invisible'}`}>
      <Sidebar title={title} items={items} onNavigate={close} variant="drawer" />
    </div>
    <main className="min-w-0 flex-1 p-4 sm:p-6"><Outlet /></main>
  </div>
</div>
```

- Below `lg`, a closed drawer is `-translate-x-full invisible`, so it is off-screen and removed from the tab order and accessibility tree. At `lg` and above, `lg:translate-x-0 lg:visible` override it.
- `bg-neutral-900/50` is a token class with opacity, not a color literal.
- The `header` landmark comes from `Navbar`, the `nav` from `Sidebar` (with `aria-label`), and the `main` from `PortalShell` (Requirement 7.10).
- `motion-reduce:transition-none` removes the slide for users who prefer reduced motion (Requirement 7.11).
- jsdom does not evaluate media queries or Tailwind CSS. Tests therefore check the reducer, the DOM state (`aria-expanded`, presence of the backdrop, focus, body class) and the presence of the responsive classes, not computed layout.

### Event table

| Event | Result |
|---|---|
| Menu IconButton activated | `TOGGLE`; open with slide-in and backdrop. |
| Backdrop clicked | `BACKDROP`; closed. |
| Escape pressed while open | `ESCAPE`; closed; focus returns to menu button. |
| Nav link selected | `NAVIGATE`; closed (via `Sidebar onNavigate`). |
| Viewport grows to 1024 px or more | `RESIZE_DESKTOP`; closed, scroll lock removed. |

## Chart Approach

### Where charts appear

Charts use data that existing API responses already return (Requirement 8.6). No new request or backend field is added.

| Page | Chart | Data source (already fetched) |
|---|---|---|
| `student/Attendance` | Horizontal bar: attendance % per course, 75 % reference line | `attendance_percentage` per course row |
| `student/Dashboard` | Bar: attendance % per course, if the dashboard response already lists courses; otherwise no chart | existing dashboard response |
| `student/Results` | Bar: percentage per course | `percentage` per course |
| `faculty/Insights` | Grouped bar: attendance % and average marks % per student | `attendance_percentage`, `average_marks_percentage` |
| `faculty/Marks` | Bar: percentage per student for the selected course | `percentage` per student row |
| `faculty/MarkAttendance` (summary table) | Bar: attendance % per student | `attendance_percentage` |

During implementation, each page's row shape is read from the existing component. Where a page has no per-item percentages in its response, it gets no chart rather than a new API call.

### Components

```ts
// charts/ChartCard.jsx
type ChartCardProps = {
  title: string                      // card heading (h2)
  data: { label: string; value: number }[] | { label: string; [series: string]: number | string }[]
  summary: string                    // text alternative, produced by summarizeSeries()
  emptyTitle?: string                // item name for EmptyState
  height?: number                    // default 280
  children: React.ReactElement       // the recharts chart, rendered inside ResponsiveContainer
}
// Renders Card > h2 + <p className="sr-only">{summary}</p> + ResponsiveContainer(width="100%", height)
// When data.length === 0 it renders EmptyState instead of the chart (Requirement 8.4).

// charts/AttendanceChart.jsx
type AttendanceChartProps = { rows: Record<string, any>[]; labelKey: string; valueKey?: string }
// Maps rows with toSeries(); each Bar cell is colored by attendanceColorKey(value); draws ReferenceLine y=75.

// charts/MarksChart.jsx
type MarksChartProps = { rows: Record<string, any>[]; labelKey: string; series: { key: string; name: string }[] }
```

The chart is `aria-hidden="true"` for assistive technology and the `sr-only` summary is the text alternative. This avoids recharts' SVG being read element by element.

### Pure helpers: `utils/chartData.js`

```js
export const ATTENDANCE_THRESHOLD = 75

// Keeps rows whose label is a string and value is a finite number; clamps nothing, rounds nothing.
export function toSeries(rows, labelKey, valueKey) { /* -> [{ label, value }] */ }

// 'success' when value >= 75, 'danger' when value < 75 (warning band: 65 <= value < 75).
export function attendanceColorKey(value) { /* 'success' | 'warning' | 'danger' */ }

// "Course A: 82%, Course B: 61%." Every label and value appears in the text.
export function summarizeSeries(series, unit = '%') { /* string */ }
```

Attendance color rule: value of 75 or more is `success`; below 75 is `warning` for 65 up to but excluding 75, and `danger` below 65. Both warning and danger satisfy Requirement 8.5 ("below 75 percent shown in the warning or danger color"). The marks chart uses `primary` for series one and `success` for series two.

### Colors: `lib/chartColors.js`

```js
import resolveConfig from 'tailwindcss/resolveConfig'
import tailwindConfig from '../../tailwind.config.js'

const { theme } = resolveConfig(tailwindConfig)
export const chartColors = {
  primary: theme.colors.primary[600],
  success: theme.colors.success[600],
  warning: theme.colors.warning[500],
  danger: theme.colors.danger[600],
  grid: theme.colors.neutral[200],
  axis: theme.colors.neutral[500],
}
```

If Vite cannot bundle `tailwindcss/resolveConfig` cleanly, the fallback is importing `tailwind.config.js` directly and reading `theme.extend.colors`. Both keep the config as the only source. The implementation checks this with `npm run build`.

## Data Models

The redesign adds no database tables, API fields or persisted state. The new data shapes are in-memory only:

```ts
type Series = { label: string; value: number }[]
type DrawerState = { open: boolean }
type DrawerEvent = 'TOGGLE' | 'OPEN' | 'CLOSE' | 'ESCAPE' | 'BACKDROP' | 'NAVIGATE' | 'RESIZE_DESKTOP'
type Tone = 'success' | 'warning' | 'danger' | 'neutral'
type SkeletonKind = 'cards' | 'table' | 'list' | 'form' | 'cards-table'
type ContrastPair = { name: string; foreground: string; background: string; large?: boolean }
// foreground/background are token paths, for example 'neutral.900' and 'white'
```

### Design-rule helpers: `utils/designRules.js`

```js
// Returns every hardcoded color literal in the text: #rgb/#rgba/#rrggbb/#rrggbbaa,
// rgb()/rgba()/hsl()/hsla()/oklch()/hwb() calls, and Tailwind arbitrary color values (bg-[#...], text-[rgb(...)]).
export function findHardcodedColors(text) { /* string[] */ }

// Returns arbitrary spacing values such as p-[13px], mx-[2rem], gap-[7px].
export function findArbitrarySpacing(text) { /* string[] */ }

// Returns class names that use a default Tailwind palette (gray-, slate-, indigo-, red-, ...) as a color.
export function findDefaultPaletteClasses(text) { /* string[] */ }

// Returns dependency names that are UI, component, styling or icon packages beyond the allowed set.
export function findForbiddenDependencies(deps) { /* string[] */ }
```

`findHardcodedColors` takes care to avoid false positives on URL fragments such as `href="#main"` by requiring a hex run of exactly 3, 4, 6 or 8 digits that ends at a word boundary and is not preceded by a word character. The forbidden-dependency check uses a deny-list of common UI libraries and families (`@mui/*`, `@chakra-ui/*`, `antd`, `@headlessui/*`, `@radix-ui/*`, `react-bootstrap`, `bootstrap`, `styled-components`, `@emotion/*`, `sass`, `@fortawesome/*`, `react-icons`, `heroicons`, `@heroicons/*`, `chart.js`, `react-chartjs-2`, `victory`, `nivo`, `@nivo/*`, `d3`, `@fontsource/*`, `@tailwindcss/*` plugins not in the allowed list) plus the allow-list from Requirement 1.5.

### Contrast: `utils/contrast.js` and `design/contrastPairs.js`

```js
export function relativeLuminance(hex) { /* WCAG 2.1 formula */ }
export function contrastRatio(hexA, hexB) { /* (L1 + 0.05) / (L2 + 0.05), L1 >= L2 */ }
export function meetsAA(ratio, large = false) { return ratio >= (large ? 3 : 4.5) }
```

`contrastPairs.js` lists every text/background token combination used in the app:

| Pair | Foreground | Background |
|---|---|---|
| Body text | `neutral.900` | `white`, `neutral.50` |
| Secondary text | `neutral.700` | `white`, `neutral.50` |
| Muted text | `neutral.600` | `white`, `neutral.50` |
| Placeholder / hint | `neutral.500` | `white` |
| Primary button | `white` | `primary.600`, `primary.700` |
| Active nav item | `primary.700` | `primary.50` |
| Link | `primary.700` | `white` |
| Success badge | `success.800` | `success.100` |
| Warning badge | `warning.800` | `warning.100` |
| Danger badge | `danger.800` | `danger.100` |
| Error panel text | `danger.800` | `danger.50` |
| Warning panel text | `warning.800` | `warning.50` |
| Danger button | `white` | `danger.600` |
| Assistant bubble | `neutral.900` | `neutral.100` |

`neutral.500` on `neutral.50` is not in the list and must not be used. Components that need muted text on a `neutral.50` background use `neutral.600`. A component that adds a new combination also adds it to this list; the contrast test then covers it.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

These properties target the pure logic layer (scanners, contrast, drawer reducer, chart data helpers, status mapping) and to shared components whose output depends on generated props. Page layout, visual style, responsive breakpoints and animation are not properties; they are covered by example, smoke and manual tests (see Testing Strategy).

Reflection on the prework: the criteria 2.7 and 2.8 share one scanner and became one property. Criteria 7.7 and 4.2 both concern `StatusBadge` output and were merged. The loading and `role="status"` criteria (5.3, 5.4, 7.9) merged into one property, and the error and `role="alert"` criteria (5.6, 5.7, 7.9) into another. Criteria 3.3, 6.12, 7.1 and 7.2 all assert class-list invariants on shared interactive components and merged into one property. Criteria 3.4 and 3.5 are covered by the arbitrary-spacing scanner.

### Property 1: Hardcoded colors are detected exactly

*For any* text, `findHardcodedColors` returns a non-empty list if and only if the text contains a hex color, a color function call or an arbitrary Tailwind color value; and *for any* text built only from token class names and ordinary words, it returns an empty list. Inserting a color literal into any color-free text makes the result non-empty.

**Validates: Requirements 2.7, 2.8**

### Property 2: Arbitrary spacing values are detected exactly

*For any* class string, `findArbitrarySpacing` flags every `p`, `m`, `gap` or `space` utility (with any side suffix) that uses a bracketed value, and flags no utility that uses a standard Spacing_Scale step.

**Validates: Requirements 3.4, 3.5**

### Property 3: Forbidden dependency check

*For any* dependency map, `findForbiddenDependencies` returns exactly the names that are UI, component, styling or icon packages other than `tailwindcss`, `postcss`, `autoprefixer`, `lucide-react` and `recharts`. Non-UI packages (such as `axios`, `react`) and the allowed packages are never returned.

**Validates: Requirements 1.5, 10.2**

### Property 4: Contrast ratio is well formed and token pairs meet AA

*For any* two colors, `contrastRatio(a, b)` equals `contrastRatio(b, a)`, lies between 1 and 21 inclusive, and equals 1 when `a` equals `b`. *For all* pairs in `contrastPairs`, the ratio resolved from `tailwind.config.js` meets 4.5 (or 3 when marked `large`).

**Validates: Requirements 7.6, 10.8**

### Property 5: StatusBadge tone and label

*For any* status string, `toneForStatus` maps `approved`, `resolved`, `present` to `success`; `pending`, `in_progress`, `leave` to `warning`; `rejected`, `open`, `absent` to `danger`; and every other string to `neutral`. *For any* status, the rendered badge contains a non-empty text label, a `rounded-full` class and the classes of its tone.

**Validates: Requirements 4.2, 7.7, 3.3**

### Property 6: Attendance color follows the 75 percent threshold

*For any* percentage between 0 and 100, `attendanceColorKey` returns `success` if and only if the value is 75 or more, and returns `warning` or `danger` for every value below 75.

**Validates: Requirements 8.5**

### Property 7: Series conversion preserves valid rows

*For any* list of rows, `toSeries` returns one point per row that has a string label and a finite numeric value, in the original order, with the values unchanged; rows without these are dropped. The output length never exceeds the input length, and an empty input gives an empty series.

**Validates: Requirements 8.1, 8.4**

### Property 8: Chart summary mentions every value

*For any* non-empty series, `summarizeSeries` returns text that contains every label and every value of the series.

**Validates: Requirements 8.2**

### Property 9: Drawer reducer transitions

*For any* sequence of drawer events starting from any state, the final `open` value equals the result of folding the transition rules: `TOGGLE` flips it, `OPEN` sets it true, and `CLOSE`, `ESCAPE`, `BACKDROP`, `NAVIGATE` and `RESIZE_DESKTOP` set it false. *For any* state, applying one of the closing events twice gives the same result as applying it once (idempotence). The body scroll-lock class is present if and only if `open` is true.

**Validates: Requirements 6.3, 6.4, 6.6**

### Property 10: Loading state is announced for every skeleton variant

*For any* skeleton variant, `ResourceState` with `loading` true renders one element with `role="status"` and `aria-busy="true"`, a visually hidden text node, a skeleton region, and none of its children.

**Validates: Requirements 5.3, 5.4, 7.9**

### Property 11: Error state shows a friendly message and retry exactly when allowed

*For any* HTTP status (including 500 and above), network error or unknown error, `ResourceState` renders an element with `role="alert"` whose text equals the message from `getErrorMessage` and contains no technical detail for statuses of 500 and above. A Retry control is present if and only if the error kind is `network`, `server` or `unknown`, and activating it calls `onRetry` once. Status 401 renders nothing.

**Validates: Requirements 5.6, 5.7, 7.9**

### Property 12: Empty state shows icon, message and optional action

*For any* item name and optional action, `EmptyState` renders a decorative icon with `aria-hidden="true"`, the text `No {itemName} yet.`, and a call-to-action control if and only if an action was provided.

**Validates: Requirements 5.5, 7.5**

### Property 13: Form fields are labelled and report errors accessibly

*For any* label text and error text, a shared `Input`, `Select` or `Textarea` renders a control that is found by its label text. When `error` is set, the control has `aria-invalid="true"` and an `aria-describedby` that points to an element containing the error text; when `error` is not set, the control has no `aria-invalid="true"`.

**Validates: Requirements 7.3, 7.8**

### Property 14: Icon-only buttons have an accessible name

*For any* non-empty label, `IconButton` renders a button whose accessible name equals the label and whose icon is `aria-hidden="true"`.

**Validates: Requirements 7.4, 7.5, 10.7**

### Property 15: Shared interactive components keep their class contract

*For any* combination of variant, size, disabled and loading props, `Button` and `IconButton` include a 40 px minimum size class, one of `rounded-lg`, `rounded-xl` or `rounded-full`, and focus-visible ring classes, and never include a bare `outline-none` without those ring classes. *For any* className and children passed to `Card`, the rendered element includes `rounded-xl`, a neutral border class and `shadow-card`.

**Validates: Requirements 3.2, 3.3, 6.12, 7.1, 7.2**

## Error Handling

| Situation | Handling |
|---|---|
| API request fails on a page | `ResourceState` renders the Error_State with a retry control where allowed. Message selection stays in `utils/errorMessage.js` (unchanged). 5xx messages never include technical details. |
| 401 | `ResourceState` renders nothing; the existing Axios interceptor clears the session and redirects. Unchanged. |
| 403 | Warning panel without retry. |
| Form validation fails | `Input`, `Select` and `Textarea` show the message beside the field with `aria-invalid` and `aria-describedby`. Page-level validation logic is unchanged. |
| Login fails | Inline `role="alert"` message under the form using the existing message text. |
| Chart data empty | `ChartCard` renders `EmptyState`. |
| Chart row has a missing or non-numeric value | `toSeries` drops the row; the remaining rows are drawn. |
| `IconButton` rendered without a label | Throws a development error through a propTypes-style check (`console.error` in dev). Production render still sets `aria-label=""` rejected by the test, so the mistake is caught in the test suite. |
| `matchMedia` unavailable (jsdom, old browsers) | `useDrawer` checks for `window.matchMedia` before subscribing; without it, the resize listener is skipped. |
| Inter font fails to load | The `font-sans` fallback stack renders the text. |
| Drawer unmounts while open | Cleanup removes the `overflow-hidden` body class and the `keydown` listener. |

## Testing Strategy

### Tools

- Vitest, jsdom and React Testing Library (already installed).
- `fast-check` for property-based tests, added as a `devDependency`. Property-based testing is not implemented from scratch.
- Each property test runs at least 100 iterations (`fc.assert(..., { numRuns: 100 })`) and carries a tag comment of the form `Feature: ui-redesign, Property <number>: <title>`. Each property is one test.
- Run with `npm test -- --run` in `frontend`. Requirement 9.3 and 9.4 are checked with that command and `npm run build`.

### Property-based tests

| File | Properties |
|---|---|
| `utils/designRules.test.js` | 1, 2, 3 |
| `utils/contrast.test.js` | 4 |
| `utils/chartData.test.js` | 6, 7, 8 |
| `hooks/drawerReducer.test.js` | 9 |
| `components/StatusBadge.test.jsx` (extended) | 5 |
| `components/ResourceState.test.jsx` (extended) | 10, 11 |
| `components/EmptyState.test.jsx` (new) | 12 |
| `components/ui/ui.test.jsx` (new) | 13, 14, 15 |

Generators: arbitrary strings mixed with injected color literals (Properties 1, 2); dependency maps with random names plus known allowed and forbidden names (Property 3); `fc.float({ min: 0, max: 100 })` (Property 6); row arrays with optional label and value fields, including `NaN`, `null` and strings (Property 7); `fc.array(fc.constantFrom(...events))` (Property 9); `fc.constantFrom` over HTTP statuses 400 to 599 plus network errors (Property 11).

### Example, smoke and integration tests

| Check | Requirement | Type |
|---|---|---|
| Scan every non-test `.js`/`.jsx` under `src` and `index.html` with `findHardcodedColors`, `findArbitrarySpacing` and `findDefaultPaletteClasses`; expect no results | 2.7, 2.8, 3.5, 10.1 | Smoke |
| Real `package.json` has `lucide-react` and `recharts` in `dependencies` and passes `findForbiddenDependencies` | 1.4, 1.5, 10.2 | Smoke |
| `index.html` contains the Inter Google Fonts link; `package.json` has no font package | 1.6 | Smoke |
| Resolved config has primary, neutral, success, warning, danger scales with the required steps, `sans` family starting with `Inter`, and `card` and `raised` shadows | 2.1 to 2.5 | Smoke |
| `index.css` applies the font, text and background tokens on `body` | 2.6 | Smoke |
| `chartColors` equals the resolved config values | 2.9 | Example |
| `PageHeader` renders `text-2xl font-semibold`; page wrapper uses `space-y-6` | 3.6, 3.7 | Example |
| `SubmitButton` shows spinner and pending label while pending | 4.3 | Example |
| No raw `<input>`, `<select>` or `<textarea>` JSX tags in `pages/` | 4.4, 4.5 | Smoke |
| `DataTable` wrapper has `overflow-x-auto`, header and hover classes | 4.7, 6.11 | Example |
| `ChatAssistant` user and assistant bubbles have different classes | 4.8 | Example |
| Every page, with a pending mocked request, has one `h1` that equals its Sidebar label and a Loading_Skeleton | 5.1, 5.2, 5.3, 10.3 | Table test over all routes |
| Every list page, with a mocked empty response, shows the Empty_State icon and message | 5.5, 10.4 | Table test |
| Every page, with a mocked failing request, shows the Error_State with a retry control | 5.6, 10.5 | Table test |
| Login page shows title, labelled form, primary submit and inline failure message | 5.9 | Example |
| `PortalShell` opens the drawer on menu activation; closes on Escape, backdrop click and link selection; focus moves in and returns; body has `overflow-hidden` while open | 6.3 to 6.6, 10.6 | Example (DOM) |
| `PortalShell` contains `header`, `nav[aria-label]` and `main` | 7.10 | Example |
| Drawer and card-grid class strings include `lg:static`, `-translate-x-full`, `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3` | 6.1, 6.2, 6.8 to 6.10 | Smoke |
| Animated elements carry `motion-reduce:` classes | 7.11 | Smoke |
| `ChartCard` renders the sr-only summary, uses `ResponsiveContainer` (mocked), renders `EmptyState` for empty data | 8.2, 8.3, 8.4 | Example |
| Page tests assert `api.get` is called with the same URLs as before | 8.6, 9.1 | Example |
| Existing tests (`auth`, `navigationAndRequestStates`, `pages.shell`, component tests) pass unchanged | 4.1, 9.1, 9.2, 9.5 | Regression |
| `npm run build` succeeds | 9.4 | Smoke |

### Not automated

- **No horizontal scroll from 320 to 1920 px (Requirement 6.7)** and the visual result of colors, spacing, radius and shadows require a real layout engine. jsdom does not evaluate Tailwind CSS. Check manually in a browser at 320, 768, 1024 and 1920 px. A Playwright check is possible later but is out of scope for this spec.
- **Chart pixel rendering.** Recharts is not tested for appearance. Tests cover the data helpers and the wrapper behavior.
- **Touch target size at runtime.** Tested at the class level only.
