# Requirements Document

## Introduction

This feature restyles the University CMS Frontend into one consistent, accessible and responsive visual design. It covers the login page and every page of the student, faculty and hostel portals. The earlier `final-polish` spec already added `ResourceState` (loading, error and empty states), `EmptyState`, `SubmitButton`, the `PortalShell` layout and a collapsible mobile Sidebar. This spec builds on those components: it restyles and extends them and does not create parallel replacements.

Current state found during inspection: `frontend/tailwind.config.js` has an empty `theme.extend`, `frontend/src/index.css` contains only the three Tailwind directives, and `frontend/package.json` has no icon or chart dependency. The design tokens, the Inter font, the icon set and the chart library therefore have to be introduced.

This is a presentation-only change. API calls, authentication logic, routes and business logic stay as they are.

## Glossary

- **Frontend**: The React/Vite application in `frontend/src`.
- **Design_System**: The set of color, font, spacing, radius and shadow tokens defined once in `frontend/tailwind.config.js`, plus the base styles in `frontend/src/index.css`.
- **Design_Token**: A named value in the Design_System, such as `primary-600`, `success-100` or `shadow-card`.
- **Primary_Palette**: The indigo/blue color scale in the Design_System used for brand and interactive elements.
- **Neutral_Palette**: The slate gray color scale in the Design_System used for text, borders and backgrounds.
- **Semantic_Palette**: The green (success), amber (warning) and red (danger) color scales in the Design_System.
- **Hardcoded_Color**: A color literal written outside `tailwind.config.js`, such as a hex value, an `rgb()` or `hsl()` value, or a Tailwind arbitrary color value like `bg-[#fff]`.
- **Spacing_Scale**: The 4 px and 8 px based scale of Tailwind spacing values used for padding, margin and gap.
- **Page**: A component in `pages/auth`, `pages/student`, `pages/faculty` or `pages/hostel` that is mapped to a route.
- **Page_Title**: The single visible `h1` heading that names a Page.
- **PortalShell**: The shared layout component (`PortalShell.jsx`) that renders Navbar, Sidebar and the Page content.
- **Sidebar**: The navigation component (`Sidebar.jsx`).
- **Navbar**: The top bar component (`Navbar.jsx`).
- **Drawer**: The Sidebar presented as a slide-in panel over the content at mobile widths.
- **Resource_State**: The shared component (`ResourceState.jsx`) that renders loading, error and empty states.
- **Loading_Skeleton**: A placeholder made of pulsing blocks whose layout approximates the content being loaded.
- **Empty_State**: The shared component (`EmptyState.jsx`) that shows an icon and a message when a list has no items.
- **Error_State**: The Resource_State output shown when a request fails, containing a friendly message and a retry control.
- **Icon_Button**: A button that shows only an icon and no visible text label.
- **Form_Control**: An input, select, textarea, checkbox or radio element.
- **Focus_Ring**: A visible outline drawn around an element that has keyboard focus.
- **AA_Contrast**: A contrast ratio of at least 4.5:1 for normal text and at least 3:1 for large text and for user-interface component boundaries, as defined by WCAG 2.1 level AA.
- **Mobile_Width**: A viewport width below 640 px.
- **Tablet_Width**: A viewport width from 640 px up to 1023 px.
- **Desktop_Width**: A viewport width of 1024 px or more.
- **Protected_Surface**: The set of API calls in `services/api.js` and page data hooks, the code in `context/AuthContext.jsx` and `ProtectedRoute.jsx`, the route definitions in `App.jsx`, and the `config` navigation entries (paths and roles).
- **Test_Suite**: The Vitest tests in `frontend/src`.

## Requirements

### Requirement 1: Allowed dependencies

**User Story:** As a project owner, I want the Frontend to stay on the agreed stack, so that the project remains simple to build and maintain.

#### Acceptance Criteria

1. THE Frontend SHALL implement all styling with Tailwind CSS utility classes and the Design_System.
2. THE Frontend SHALL render all icons with the `lucide-react` package.
3. THE Frontend SHALL render all charts with the `recharts` package.
4. THE Frontend SHALL declare `lucide-react` and `recharts` in `frontend/package.json` `dependencies`.
5. THE Frontend SHALL declare no UI, component, styling or icon package in `frontend/package.json` other than `tailwindcss`, `postcss`, `autoprefixer`, `lucide-react` and `recharts`.
6. THE Frontend SHALL load the Inter font without adding a font package to `frontend/package.json`.

### Requirement 2: Design tokens defined once

**User Story:** As a developer, I want colors, fonts and spacing defined in one place, so that the look of the whole application can be changed without editing components.

#### Acceptance Criteria

1. THE Design_System SHALL define the Primary_Palette as an indigo/blue scale from 50 to 900 in `tailwind.config.js`.
2. THE Design_System SHALL define the Neutral_Palette as a slate gray scale from 50 to 900 in `tailwind.config.js`.
3. THE Design_System SHALL define the Semantic_Palette with a green `success` scale, an amber `warning` scale and a red `danger` scale, each with at least the 50, 100, 500, 600 and 700 steps, in `tailwind.config.js`.
4. THE Design_System SHALL define `Inter` followed by a system sans-serif fallback stack as the default `sans` font family in `tailwind.config.js`.
5. THE Design_System SHALL define a soft card shadow Design_Token and a soft raised shadow Design_Token in `tailwind.config.js`.
6. THE Design_System SHALL set the default body font, body text color and page background color through Design_Tokens in `index.css`.
7. THE Frontend SHALL contain no Hardcoded_Color in any file under `frontend/src` or in `frontend/index.html`.
8. THE Frontend SHALL reference colors in components only through Design_Token class names.
9. WHERE a chart needs a color value as a JavaScript string, THE Frontend SHALL read the value from the Design_System through `tailwindcss/resolveConfig` or a shared chart-colors module that imports it.

### Requirement 3: Typography, shape, shadow and spacing

**User Story:** As a user, I want a consistent, calm visual style, so that every portal looks like the same product.

#### Acceptance Criteria

1. THE Frontend SHALL render all text in the Inter font family.
2. THE Frontend SHALL render every card surface with the `rounded-xl` radius, a Neutral_Palette border and the soft card shadow Design_Token.
3. THE Frontend SHALL render buttons, Form_Controls and badges with a radius from the Design_System radius scale (`rounded-lg`, `rounded-xl` or `rounded-full`).
4. THE Frontend SHALL apply padding, margin and gap using only values from the Spacing_Scale.
5. THE Frontend SHALL contain no arbitrary spacing value (for example `p-[13px]`) in any component or Page.
6. THE Frontend SHALL give each Page content area a vertical gap of at least 24 px between its major sections at Tablet_Width and Desktop_Width.
7. THE Frontend SHALL apply one consistent type scale: `text-2xl` semibold for Page_Title, `text-lg` semibold for section headings, `text-sm` for table cells and form labels, and `text-base` for body text.

### Requirement 4: Shared component restyling

**User Story:** As a developer, I want the existing shared components restyled once, so that all Pages inherit the new design without duplicated markup.

#### Acceptance Criteria

1. THE Frontend SHALL apply the Design_System to `Navbar`, `Sidebar`, `PortalShell`, `DashboardCard`, `StatCard`, `DataTable`, `StatusBadge`, `SubmitButton`, `ResourceState`, `EmptyState`, `CourseSelect` and `ChatAssistant` without changing their exported names, props or callback signatures.
2. THE StatusBadge SHALL render each status using the Semantic_Palette: success for `approved`, `resolved` and `present`; warning for `pending`, `in_progress` and `leave`; danger for `rejected`, `open` and `absent`.
3. THE SubmitButton SHALL render a Primary_Palette filled style, and WHILE a submission is in progress SHALL render a spinner icon from `lucide-react` together with the pending label.
4. THE Frontend SHALL provide shared `Button`, `Input`, `Select`, `Textarea` and `Card` components that apply the Design_System, WHERE no existing shared component already provides the same element.
5. THE Frontend SHALL use the shared `Input`, `Select` and `Textarea` components for every Form_Control on every Page.
6. THE Frontend SHALL use the shared `Card` component for every card surface on every Page.
7. THE DataTable SHALL render a Neutral_Palette header row, row dividers, and a hover highlight on body rows.
8. THE ChatAssistant SHALL render user and assistant messages with visually distinct Design_Token styles.

### Requirement 5: Required page elements

**User Story:** As a user, I want every page to show a title and clear loading, empty and error feedback, so that I always know what a page is and what it is doing.

#### Acceptance Criteria

1. THE Frontend SHALL render exactly one Page_Title on every Page.
2. THE Frontend SHALL render the Page_Title as an `h1` element that names the Page in the user's wording, matching the Sidebar label of the Page.
3. WHILE a Page is waiting for an API response, THE Resource_State SHALL render a Loading_Skeleton whose layout matches the content type of the Page (stat cards, table rows, list items or form).
4. THE Resource_State SHALL announce the loading state to assistive technology through `aria-busy` and a visually hidden status text.
5. WHEN an API response for a Page contains an empty list, THE Empty_State SHALL render a `lucide-react` icon, a message naming the missing items and, WHERE the current role can create them, a call-to-action control.
6. IF an API request for a Page fails, THEN THE Resource_State SHALL render the Error_State with a `lucide-react` icon, a friendly message and a retry control.
7. THE Error_State SHALL preserve the message selection rules of `final-polish` Requirement 6 criteria 7 to 11, including the omission of technical details for status 500 and above.
8. THE Resource_State SHALL be used by every Page that fetches data.
9. THE Login Page SHALL render a Page_Title, a labelled form, a Primary_Palette submit control and a friendly inline message when authentication fails.

### Requirement 6: Responsive layout

**User Story:** As a user on a phone, tablet or desktop, I want the layout to adapt to my screen, so that I can use every portal on any device.

#### Acceptance Criteria

1. WHILE the viewport is Desktop_Width, THE PortalShell SHALL render the Sidebar as a persistent column beside the content.
2. WHILE the viewport is Mobile_Width or Tablet_Width, THE PortalShell SHALL render the Sidebar as a Drawer that is closed by default.
3. WHEN the user activates the menu Icon_Button in the Navbar, THE PortalShell SHALL open the Drawer with a slide-in transition and show a dimmed backdrop over the content.
4. WHEN the user activates the backdrop, presses the Escape key, or selects a navigation link while the Drawer is open, THE PortalShell SHALL close the Drawer.
5. WHILE the Drawer is open, THE PortalShell SHALL move keyboard focus into the Drawer and return focus to the menu Icon_Button when the Drawer closes.
6. WHILE the Drawer is open, THE PortalShell SHALL prevent the page content behind the backdrop from scrolling.
7. THE Frontend SHALL render every Page at viewport widths from 320 px up to 1920 px without horizontal page scrolling.
8. WHILE the viewport is Mobile_Width, THE Frontend SHALL render stat and dashboard cards in one column.
9. WHILE the viewport is Tablet_Width, THE Frontend SHALL render stat and dashboard cards in two columns.
10. WHILE the viewport is Desktop_Width, THE Frontend SHALL render stat and dashboard cards in three or four columns.
11. WHILE a table is wider than its container, THE DataTable SHALL scroll horizontally inside its own container and keep the rest of the Page fixed.
12. THE Frontend SHALL give every interactive control a touch target of at least 40 px by 40 px at Mobile_Width.

### Requirement 7: Accessibility

**User Story:** As a user who relies on a keyboard or assistive technology, I want the interface to be operable and readable, so that I can use the CMS independently.

#### Acceptance Criteria

1. WHEN an interactive element receives keyboard focus, THE Frontend SHALL draw a Focus_Ring in the Primary_Palette with an offset, using `focus-visible` styling.
2. THE Frontend SHALL keep a Focus_Ring visible on every link, button, Form_Control and Drawer control, and SHALL not remove the default outline without supplying a replacement.
3. THE Frontend SHALL associate every Form_Control with a visible `label` element through matching `htmlFor` and `id` attributes, or with an `aria-label` WHERE a visible label does not fit the design.
4. THE Frontend SHALL give every Icon_Button an `aria-label` that describes its action.
5. THE Frontend SHALL mark purely decorative icons with `aria-hidden="true"`.
6. THE Design_System SHALL pair text and background Design_Tokens so that every text and background combination used in the Frontend meets AA_Contrast.
7. THE Frontend SHALL not use color as the only means of conveying status, and each StatusBadge SHALL include a text label.
8. WHEN a form field fails validation, THE Frontend SHALL show an error message beside the field and associate the message with the field through `aria-describedby` and `aria-invalid`.
9. THE Frontend SHALL render the Error_State with `role="alert"` and the loading state with `role="status"`.
10. THE Frontend SHALL render landmark elements `header`, `nav` and `main` in PortalShell, with an `aria-label` on each `nav`.
11. WHERE a user has enabled the `prefers-reduced-motion` setting, THE Frontend SHALL disable the Drawer slide transition, skeleton pulse and spinner animation other than a static spinner icon.

### Requirement 8: Charts

**User Story:** As a student or faculty member, I want key numbers shown as clear charts, so that I can read attendance and marks trends at a glance.

#### Acceptance Criteria

1. WHERE a Page displays attendance percentages or marks distributions that are already returned by an existing API response, THE Frontend SHALL render them with a `recharts` chart.
2. THE Frontend SHALL render each chart inside a Card with a heading and a text summary of the plotted values for assistive technology.
3. WHILE the viewport width changes, THE Frontend SHALL resize each chart to the width of its Card through `ResponsiveContainer`.
4. WHEN the data for a chart is an empty list, THE Frontend SHALL render the Empty_State in place of the chart.
5. THE Frontend SHALL use Semantic_Palette and Primary_Palette colors for chart series, with attendance below 75 percent shown in the warning or danger color.
6. THE Frontend SHALL not add any new API call or backend field to supply chart data.

### Requirement 9: Behavior preservation

**User Story:** As a project owner, I want the restyle to leave application behavior untouched, so that the verified security and business logic does not regress.

#### Acceptance Criteria

1. THE Frontend SHALL leave every file and symbol in the Protected_Surface unchanged in behavior, including request URLs, methods, payloads, the JWT interceptor, the 401 handling, route paths and role-based redirects.
2. THE Frontend SHALL leave the attendance percentage and grade calculations unchanged.
3. WHEN the Test_Suite is run with `npm test -- --run` in `frontend`, THE Test_Suite SHALL finish with zero failures.
4. WHEN `npm run build` is run in `frontend`, THE Frontend SHALL build without errors.
5. WHEN a restyled shared component is rendered with its existing props, THE Frontend SHALL render the same text content and accessible roles as before the restyle, apart from added icons, headings and labels required by this spec.

### Requirement 10: Design-rule verification

**User Story:** As a developer, I want automated checks for the design rules, so that later changes cannot silently break the Design_System.

#### Acceptance Criteria

1. THE Test_Suite SHALL include a test that scans every `.jsx` and `.js` file under `frontend/src` and `frontend/index.html` and fails WHEN a Hardcoded_Color is found.
2. THE Test_Suite SHALL include a test that fails WHEN `frontend/package.json` declares a UI or icon package other than `lucide-react` and `recharts`.
3. THE Test_Suite SHALL include a test that renders every Page with a mocked pending request and asserts that the Loading_Skeleton and one `h1` element are present.
4. THE Test_Suite SHALL include a test that renders every list Page with a mocked empty response and asserts that the Empty_State icon and message are present.
5. THE Test_Suite SHALL include a test that renders every Page with a mocked failing request and asserts that the Error_State with a retry control is present.
6. THE Test_Suite SHALL include a test that asserts the Drawer opens on menu activation, and closes on Escape, backdrop activation and link selection.
7. THE Test_Suite SHALL include a test that asserts every Icon_Button rendered by the shared components has a non-empty `aria-label`.
8. THE Test_Suite SHALL include a test that asserts every pair of text and background Design_Tokens listed for use in the Frontend meets AA_Contrast.
