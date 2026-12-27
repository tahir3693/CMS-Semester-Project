# Requirements Document

## Introduction

This feature upgrades the visual design and user experience of the University CMS Frontend so that it looks like a modern SaaS product. It covers the login page, the Student, Faculty and Hostel portals and the AI assistant. It is a presentation-only change: backend code, API contracts, routes, permissions and business logic stay as they are, and all existing tests keep passing.

The earlier `ui-redesign` spec already delivered design tokens, `Button`, `Input`, `Select`, `Textarea`, `Card`, `IconButton`, `Radio`, `StatusBadge`, `Skeleton`, `PageHeader`, `EmptyState`, `ResourceState`, `DataTable`, `StatCard`, `PortalShell` with a mobile drawer, `ChatAssistant`, and attendance and marks charts built with `recharts`. This spec builds on that work. It adds the missing shared components (Badge, Modal, Table, Tabs, Toast), dark mode, a collapsible sidebar, a split-screen login, a floating assistant panel, list search, sorting and pagination, a 404 page and document metadata.

Findings from inspecting the workspace:

- The request refers to a design steering file. `.kiro/steering` contains only `product.md`, `structure.md` and `tech.md`. Requirement 12 therefore defines the responsive and accessibility rules inside this spec.
- No endpoint returns a GPA. The student results endpoint returns per-course percentage and grade. The GPA trend chart is therefore limited to values derivable from data already returned (Requirement 7.4).
- The hostel dashboard endpoint returns total rooms, available beds, pending applications and open complaints. Hostel occupancy is derived from total beds and available beds when both are present.

## Glossary

- **Frontend**: The React/Vite application in `frontend/src`.
- **Design_System**: The Tailwind theme tokens in `frontend/tailwind.config.js`, the base styles in `frontend/src/index.css` and the shared components in `frontend/src/components/ui`.
- **UI_Kit**: The set of shared components in `frontend/src/components/ui`: Button, Card, Input, Select, Badge, Modal, Table, Tabs, Skeleton, EmptyState, Toast, StatCard and PageHeader.
- **Theme_Token**: A named color, font, radius or shadow value defined in `tailwind.config.js`.
- **Hardcoded_Color**: A color literal (hex, `rgb()`, `hsl()` or Tailwind arbitrary color value) written outside `tailwind.config.js`.
- **Light_Theme**: The default color scheme of the Frontend.
- **Dark_Theme**: The alternate color scheme applied when the `dark` class is present on the document root element.
- **Theme_Toggle**: The control in the Top_Bar that switches between Light_Theme and Dark_Theme.
- **Theme_Preference**: The value `light` or `dark` stored in `localStorage` under the key `cms-theme`.
- **App_Shell**: The layout that wraps every portal page: Sidebar, Top_Bar and main content (`PortalShell`).
- **Sidebar**: The navigation panel of the App_Shell. It shows the logo, the portal name and one icon link per navigation item.
- **Collapsed_Sidebar**: The Sidebar at Desktop_Width reduced to icons only.
- **Drawer**: The Sidebar presented as a slide-in panel at Mobile_Width and Tablet_Width.
- **Top_Bar**: The header of the App_Shell showing the Page_Title, the Theme_Toggle and the User_Menu.
- **User_Menu**: The control in the Top_Bar showing the avatar, user name, Role_Badge and a logout action.
- **Role_Badge**: A Badge showing the role of the signed-in user.
- **Page**: A component in `pages/auth`, `pages/student`, `pages/faculty` or `pages/hostel` that is mapped to a route.
- **Page_Title**: The single `h1` heading that names a Page and matches its Sidebar label.
- **Login_Page**: The Page at `/login`.
- **Brand_Panel**: The decorative branding half of the Login_Page.
- **Toast**: A transient, non-blocking message that reports a success, error or information outcome.
- **Toast_Region**: The container that renders Toasts and announces them to assistive technology.
- **Modal**: A dialog rendered over the page that blocks interaction with the content behind it.
- **Data_List**: A Page section that shows a collection of records as a table at Desktop_Width and as cards at Mobile_Width.
- **Card_List**: The stacked card presentation of a Data_List at Mobile_Width.
- **Resource_State**: The existing shared component that renders loading, error and empty states for a Page.
- **Skeleton**: A placeholder made of pulsing blocks shown while data loads.
- **Empty_State**: The shared component showing an icon and a message when there are no items.
- **Error_State**: The Resource_State output shown when a request fails, with a friendly message and a retry control.
- **Dashboard**: The dashboard Page of a portal.
- **Stat_Card**: A card showing an icon, a label and a value.
- **Quick_Action**: A button or link on a Dashboard that navigates to an existing route.
- **Assistant_Widget**: The floating chat button and chat panel that give access to the AI Campus Assistant on student and faculty pages.
- **Chat_Panel**: The panel opened by the Assistant_Widget.
- **Typing_Indicator**: The animated element shown in the Chat_Panel while a reply is pending.
- **Suggested_Question**: A chip in the Chat_Panel that submits a predefined question.
- **Mobile_Width**: A viewport width below 640 px.
- **Tablet_Width**: A viewport width from 640 px up to 1023 px.
- **Desktop_Width**: A viewport width of 1024 px or more.
- **AA_Contrast**: A contrast ratio of at least 4.5:1 for normal text and at least 3:1 for large text and component boundaries (WCAG 2.1 level AA).
- **Icon_Button**: A button that shows only an icon and no visible text label.
- **Focus_Ring**: A visible outline drawn around an element that has keyboard focus.
- **Protected_Surface**: The code in `services/api.js`, `context/AuthContext.jsx`, `components/ProtectedRoute.jsx`, `hooks/useApiResource.js`, the route and role definitions in `App.jsx`, and the paths and roles in `config/sidebarItems.js`.
- **Test_Suite**: The Vitest tests under `frontend/src`, run with `npm test -- --run`.

## Requirements

### Requirement 1: UI_Kit components

**User Story:** As a developer, I want one reusable set of styled components, so that every Page looks consistent and needs little markup.

#### Acceptance Criteria

1. THE UI_Kit SHALL export `Button`, `Card`, `Input`, `Select`, `Badge`, `Modal`, `Table`, `Tabs`, `Skeleton`, `EmptyState`, `Toast`, `StatCard` and `PageHeader` from `frontend/src/components/ui`.
2. THE UI_Kit SHALL style every component with Theme_Token class names only.
3. THE Frontend SHALL contain no Hardcoded_Color outside `tailwind.config.js`.
4. THE Button SHALL support the variants `primary`, `secondary`, `danger` and `ghost`, a `loading` state and a `disabled` state.
5. WHILE a Button is in the `loading` state, THE Button SHALL render a spinner icon, set `aria-busy="true"` and ignore click events.
6. THE Badge SHALL support the tones `neutral`, `primary`, `success`, `warning` and `danger` and SHALL render a text label.
7. THE Tabs SHALL render a `tablist` with `tab` and `tabpanel` roles, mark the active tab with `aria-selected="true"`, and move the active tab with the Left Arrow and Right Arrow keys.
8. THE Table SHALL render a header row, body rows, row hover highlight and an optional sortable column header.
9. THE Frontend SHALL declare no new package in `frontend/package.json`.
10. WHERE an existing component in `frontend/src/components` provides the same element as a UI_Kit component, THE Frontend SHALL re-export the UI_Kit component from the existing path so that existing imports keep working.

### Requirement 2: Dark mode

**User Story:** As a user, I want a dark theme I can switch on, so that the CMS is comfortable to read in low light.

#### Acceptance Criteria

1. THE Design_System SHALL define Dark_Theme styling through the Tailwind `dark:` variant activated by the `dark` class on the document root element.
2. THE App_Shell SHALL render the Theme_Toggle in the Top_Bar with an `aria-label` that names the action (for example `Switch to dark theme`).
3. WHEN the user activates the Theme_Toggle, THE Frontend SHALL switch between Light_Theme and Dark_Theme and write the new Theme_Preference to `localStorage`.
4. WHEN the Frontend starts and a valid Theme_Preference exists in `localStorage`, THE Frontend SHALL apply that theme before the first paint of the Page content.
5. WHEN the Frontend starts and no valid Theme_Preference exists, THE Frontend SHALL apply the theme that matches the `prefers-color-scheme` media query.
6. IF the value stored in `localStorage` for `cms-theme` is neither `light` nor `dark`, THEN THE Frontend SHALL ignore the value and apply the default theme from criterion 5.
7. IF `localStorage` is unavailable or throws on access, THEN THE Frontend SHALL apply the default theme from criterion 5 and SHALL continue to work.
8. THE Frontend SHALL render every text and background Theme_Token pair used in Dark_Theme with AA_Contrast.
9. THE Frontend SHALL render the Login_Page, every Page, every UI_Kit component and every chart in Dark_Theme without unreadable text or invisible borders.
10. THE Login_Page SHALL apply the stored Theme_Preference although the Top_Bar is not rendered.

### Requirement 3: App shell

**User Story:** As a user, I want a clear navigation frame, so that I always know where I am and can move around quickly.

#### Acceptance Criteria

1. THE Sidebar SHALL show the CMS logo and the portal name (`Student Portal`, `Faculty Portal` or `Hostel Portal`) at the top.
2. THE Sidebar SHALL render each navigation item with a `lucide-react` icon and a text label, using the paths and roles from `config/sidebarItems.js` unchanged.
3. THE Sidebar SHALL highlight the item that matches the current route and set `aria-current="page"` on it.
4. THE Top_Bar SHALL show the Page_Title of the current route.
5. THE Top_Bar SHALL show the User_Menu with an avatar of the user's initials, a display name derived from the stored email address, the Role_Badge and a logout action.
6. WHEN the user activates the User_Menu control, THE Top_Bar SHALL open a menu containing the logout action, and WHEN the user presses Escape or activates an item or an outside area, THE Top_Bar SHALL close it.
7. WHEN the user activates the logout action, THE App_Shell SHALL call the existing `logout` function and navigate to `/login`.
8. WHILE the viewport is Desktop_Width, THE App_Shell SHALL render a collapse control that switches the Sidebar between full width and Collapsed_Sidebar.
9. WHILE the Sidebar is a Collapsed_Sidebar, THE Sidebar SHALL keep an accessible name and a tooltip on every item.
10. WHEN the user changes the collapse state, THE App_Shell SHALL write the state to `localStorage` and restore it on the next start.
11. WHILE the viewport is Mobile_Width or Tablet_Width, THE App_Shell SHALL render the Sidebar as a Drawer that is closed by default.
12. WHEN the user activates the menu button, THE App_Shell SHALL slide the Drawer in and show a dimmed backdrop.
13. WHEN the user activates the backdrop, presses Escape or selects a navigation item while the Drawer is open, THE App_Shell SHALL close the Drawer.
14. WHILE the Drawer is open, THE App_Shell SHALL move keyboard focus into the Drawer, keep focus inside it, prevent the content behind it from scrolling, and return focus to the menu button when it closes.

### Requirement 4: Login page

**User Story:** As a user, I want a polished sign-in screen, so that my first impression of the CMS is professional and the form is easy to use.

#### Acceptance Criteria

1. WHILE the viewport is Desktop_Width, THE Login_Page SHALL render a split-screen layout with the Brand_Panel on one half and the sign-in form on the other half.
2. WHILE the viewport is Mobile_Width or Tablet_Width, THE Login_Page SHALL hide the Brand_Panel body and render the logo above a single-column form.
3. THE Brand_Panel SHALL show the CMS logo, the product name and a short description of the three portals.
4. THE Login_Page SHALL render exactly one `h1`, a labelled email field, a labelled password field and a submit Button.
5. THE Login_Page SHALL render a control that switches the password field between hidden and visible, with an `aria-label` and `aria-pressed` that reflect its state.
6. WHEN the user submits the form and the email field is empty, THE Login_Page SHALL show a message beside that field and SHALL NOT send a login request.
7. WHEN the user submits the form and the email field does not contain a valid email address, THE Login_Page SHALL show a message beside that field and SHALL NOT send a login request.
8. WHEN the user submits the form and the password field is empty, THE Login_Page SHALL show a message beside that field and SHALL NOT send a login request.
9. WHEN a field has a validation message, THE Login_Page SHALL set `aria-invalid="true"` on the field and link the message through `aria-describedby`.
10. WHILE a login request is pending, THE Login_Page SHALL disable the submit Button, show a spinner with the label `Signing in...` and keep the entered values.
11. IF the login request fails because of wrong credentials, THEN THE Login_Page SHALL show an inline message with `role="alert"` stating that the email or password is incorrect.
12. IF the login request fails because of a network or server error, THEN THE Login_Page SHALL show an inline message with `role="alert"` that differs from the wrong-credentials message.
13. THE Login_Page SHALL leave the login request, token storage and role-based redirect unchanged.

### Requirement 5: Toasts

**User Story:** As a user, I want brief confirmation or error messages after my actions, so that I know whether an action worked.

#### Acceptance Criteria

1. THE Frontend SHALL provide a Toast provider and a hook that lets any Page show a Toast with a type (`success`, `error` or `info`) and a message.
2. THE Toast_Region SHALL announce success and info Toasts with `role="status"` and error Toasts with `role="alert"`.
3. WHEN a Toast is shown, THE Toast_Region SHALL remove it after 5 seconds, unless the pointer is over it or keyboard focus is inside it.
4. THE Toast SHALL include a dismiss control with an `aria-label`.
5. WHEN a Toast is dismissed or expires, THE Toast_Region SHALL remove only that Toast.
6. WHILE more than 4 Toasts are active, THE Toast_Region SHALL remove the oldest Toast so that at most 4 are visible.
7. WHEN a form submission on a Page succeeds, THE Page SHALL show a success Toast naming the completed action.
8. IF a form submission on a Page fails, THEN THE Page SHALL show an error Toast containing the message selected by the existing error-message utility and SHALL keep the entered values.

### Requirement 6: Forms and modals

**User Story:** As a user, I want consistent forms and dialogs, so that I can enter data quickly and see what is wrong.

#### Acceptance Criteria

1. THE Frontend SHALL render every form control on every Page with the UI_Kit Input, Select or Textarea component.
2. THE Input, Select and Textarea SHALL render a visible label associated through `htmlFor` and `id`.
3. WHEN a form field fails validation, THE Frontend SHALL show an error message beside the field, set `aria-invalid="true"` and link the message through `aria-describedby`.
4. WHEN a form field value changes after a validation message was shown, THE Frontend SHALL clear the message once the value is valid.
5. WHILE a form submission is pending, THE Frontend SHALL disable the submit Button, show its loading state and prevent a second submission.
6. THE Modal SHALL render with `role="dialog"`, `aria-modal="true"` and an accessible name from its title.
7. WHEN a Modal opens, THE Modal SHALL move focus into the dialog and keep Tab and Shift+Tab focus inside it.
8. WHEN the user presses Escape or activates the close control or the backdrop, THE Modal SHALL close and return focus to the control that opened it.
9. WHILE a Modal is open, THE Modal SHALL prevent the content behind it from scrolling.
10. WHERE a Modal contains a destructive action, THE Modal SHALL render that action with the `danger` Button variant.
11. THE Frontend SHALL replace the existing inline detail and confirmation panels on Pages with the Modal WHERE a dialog improves the flow, without changing the requests they send.

### Requirement 7: Dashboards

**User Story:** As a student, faculty member or hostel administrator, I want a dashboard with key numbers, charts and shortcuts, so that I can see my situation at a glance.

#### Acceptance Criteria

1. THE Dashboard of each portal SHALL render Stat_Cards with a `lucide-react` icon, a label and a value taken from the existing dashboard response.
2. THE Student Dashboard SHALL render an attendance chart with one bar per course using the per-course attendance percentages already returned by the existing endpoints.
3. THE Student Dashboard SHALL render recent announcements from the existing announcements endpoint, limited to the 5 most recent.
4. WHERE the existing results response contains a per-course percentage for at least two courses, THE Student Dashboard SHALL render a line chart of those percentages in the order returned, titled so that it does not claim to be a GPA.
5. THE Hostel Dashboard SHALL render an occupancy chart of occupied and available beds WHERE the existing dashboard or rooms response provides both counts.
6. THE Faculty Dashboard SHALL render a chart or Stat_Cards of assigned courses and enrolled students from the existing dashboard response.
7. THE Dashboard of each portal SHALL render at least two Quick_Actions that navigate to existing routes the signed-in role may access.
8. IF no existing endpoint provides the data for a chart, THEN THE Dashboard SHALL omit that chart and SHALL NOT add an API call, a field or a backend change.
9. WHEN the data for a chart is an empty list, THE Dashboard SHALL render the Empty_State in place of the chart.
10. THE Dashboard SHALL render each chart inside a Card with a heading and a text summary for assistive technology, and SHALL resize the chart to the width of its Card.
11. THE Dashboard SHALL render each chart in Dark_Theme with colors resolved from the Design_System.

### Requirement 8: Lists and tables

**User Story:** As a user working with records, I want to search, sort and page through them on any device, so that I can find what I need without horizontal scrolling.

#### Acceptance Criteria

1. THE Data_List SHALL provide a search field that filters the loaded rows by a case-insensitive match on the displayed text columns.
2. WHEN the search text changes, THE Data_List SHALL return to the first page.
3. WHEN the search text matches no row, THE Data_List SHALL render the Empty_State with a message naming the search text.
4. THE Data_List SHALL allow sorting on columns marked sortable by activating the column header, cycling ascending, descending and unsorted.
5. THE Data_List SHALL set `aria-sort` on the sorted column header.
6. THE Data_List SHALL sort numeric columns by numeric value and text columns by case-insensitive text comparison.
7. THE Data_List SHALL show 10 rows per page by default and render pagination controls only WHEN the filtered row count exceeds the page size.
8. THE Data_List SHALL render previous and next controls, the current page and the total page count, and SHALL disable the previous control on the first page and the next control on the last page.
9. WHERE a column holds a status, THE Data_List SHALL render the value as a Badge with a text label and the tone mapped by the existing status mapping.
10. WHILE the viewport is Mobile_Width, THE Data_List SHALL render the rows as a Card_List with each column shown as a labelled line, and SHALL NOT render a horizontally scrolling table.
11. WHILE the viewport is Tablet_Width or Desktop_Width, THE Data_List SHALL render the rows as a Table with row hover highlight.
12. THE Frontend SHALL perform search, sort and pagination in the browser on data already loaded, without adding a request parameter or an API call.
13. THE Frontend SHALL apply the Data_List to the lists of courses, timetable, announcements, results, hostel applications, hostel rooms, complaints, allocations, marks and faculty students, WHERE the list can contain more than one row.

### Requirement 9: Page states

**User Story:** As a user, I want every page to tell me when it is loading, empty or broken, so that I am never looking at a blank screen.

#### Acceptance Criteria

1. THE Frontend SHALL render exactly one Page_Title on every Page, matching the Sidebar label of that Page.
2. WHILE a Page waits for data, THE Resource_State SHALL render a Skeleton whose layout matches the content type (stat cards, table rows, list items or form) and SHALL expose `role="status"` with `aria-busy="true"` and a visually hidden text.
3. WHEN a response for a Page contains an empty list, THE Resource_State SHALL render the Empty_State with an icon and a message naming the missing items.
4. IF a request for a Page fails, THEN THE Resource_State SHALL render the Error_State with `role="alert"`, an icon, a friendly message and a retry control.
5. THE Error_State SHALL omit technical details for server errors and SHALL keep the message selection of the existing error-message utility.
6. THE Frontend SHALL apply the Resource_State to every Page that fetches data.

### Requirement 10: AI assistant widget

**User Story:** As a student or faculty member, I want the assistant available from any page, so that I can ask a question without leaving my work.

#### Acceptance Criteria

1. WHILE a student or faculty user is signed in, THE App_Shell SHALL render the Assistant_Widget as a floating button fixed at the bottom-right of the viewport.
2. WHILE a hostel admin or system admin user is signed in, THE App_Shell SHALL NOT render the Assistant_Widget.
3. THE Assistant_Widget button SHALL have an `aria-label`, `aria-expanded` and `aria-controls` that reference the Chat_Panel.
4. WHEN the user activates the Assistant_Widget button, THE Assistant_Widget SHALL open the Chat_Panel and move focus to the message input.
5. WHEN the user presses Escape or activates the close control, THE Assistant_Widget SHALL close the Chat_Panel and return focus to the floating button.
6. THE Chat_Panel SHALL render user messages and assistant messages as visually distinct bubbles, and SHALL render a message list with `role="log"` and `aria-live="polite"`.
7. WHILE a reply is pending, THE Chat_Panel SHALL render the Typing_Indicator, disable the send control and keep the typed text.
8. THE Chat_Panel SHALL render at least three Suggested_Questions for the signed-in role when the conversation is empty.
9. WHEN the user activates a Suggested_Question, THE Chat_Panel SHALL send that question through the existing assistant request as if the user had typed it.
10. WHEN the user activates the clear conversation control, THE Chat_Panel SHALL remove all messages and show the Suggested_Questions again.
11. IF the assistant request fails, THEN THE Chat_Panel SHALL render an error message in the conversation with a retry control and SHALL keep the question.
12. THE Chat_Panel SHALL send the same request URL, method and payload as the existing `ChatAssistant` component.
13. WHILE the viewport is Mobile_Width, THE Chat_Panel SHALL fill the viewport width and leave the floating button reachable.
14. THE existing Assistant Pages SHALL keep working and SHALL render the same conversation component as the Chat_Panel.
15. WHILE the current route is an Assistant Page, THE App_Shell SHALL NOT render the Assistant_Widget.

### Requirement 11: Not found page and document metadata

**User Story:** As a user, I want a helpful page for wrong addresses and a consistent browser tab, so that the product feels finished.

#### Acceptance Criteria

1. WHEN the user opens a path that is outside the `/student`, `/faculty` and `/hostel` route prefixes and matches no other route, THE Frontend SHALL render a 404 page with one `h1`, an explanation and a link back to the portal home of the signed-in role or to `/login` for an anonymous visitor.
2. THE 404 page SHALL render in Light_Theme and Dark_Theme with AA_Contrast.
3. THE Frontend SHALL leave the existing route paths, role guards and redirects unchanged, including the redirect of unknown paths inside a portal prefix to that portal's dashboard, and SHALL only replace the top-level fallback that handles other unmatched paths while keeping `/` redirecting to the home of the signed-in role.
4. THE Frontend SHALL provide one favicon in `frontend/public` referenced from `frontend/index.html`.
5. THE Frontend SHALL set a `<title>` for every Page in the form `<Page_Title> | University CMS`.
6. WHEN the route changes, THE Frontend SHALL update `document.title`.
7. THE `frontend/index.html` SHALL contain a `description` meta tag, a `viewport` meta tag, a `theme-color` meta tag and Open Graph `og:title` and `og:description` meta tags.
8. THE `theme-color` meta tag SHALL use a color value that is defined by a Theme_Token or listed in an allowlist of the Hardcoded_Color scan.

### Requirement 12: Responsive and accessible

**User Story:** As a user on any device or with assistive technology, I want the CMS to be usable, so that nobody is excluded.

#### Acceptance Criteria

1. THE Frontend SHALL render every Page without horizontal page scrolling at viewport widths from 320 px to 1920 px.
2. THE Frontend SHALL render Stat_Cards in one column at Mobile_Width, two columns at Tablet_Width and three or four columns at Desktop_Width.
3. THE Frontend SHALL give every interactive control a touch target of at least 40 px by 40 px.
4. WHEN an interactive element receives keyboard focus, THE Frontend SHALL draw a Focus_Ring with an offset using `focus-visible` styling in both Light_Theme and Dark_Theme.
5. THE Frontend SHALL give every Icon_Button an `aria-label` and mark purely decorative icons with `aria-hidden="true"`.
6. THE Frontend SHALL render the landmarks `header`, `nav` (with an `aria-label`) and `main` in the App_Shell, and a skip link as the first focusable element that moves focus to `main`.
7. THE Frontend SHALL NOT use color as the only means of conveying status.
8. THE Frontend SHALL pair every text and background Theme_Token used in Light_Theme with AA_Contrast.
9. WHERE the user has enabled `prefers-reduced-motion`, THE Frontend SHALL disable the drawer slide, Toast animation, skeleton pulse, typing animation and chart animation.
10. THE Frontend SHALL support operation of every control by keyboard alone.

### Requirement 13: Behavior preservation and tests

**User Story:** As a project owner, I want the restyle to leave behavior untouched and the new components tested, so that nothing regresses.

#### Acceptance Criteria

1. THE Frontend SHALL leave the Protected_Surface unchanged in behavior, including request URLs, methods, payloads, the JWT interceptor and the 401 handling.
2. THE Frontend SHALL leave the attendance percentage and grade calculations unchanged.
3. THE Frontend SHALL NOT change any file under `backend`.
4. WHEN the Test_Suite runs with `npm test -- --run` in `frontend`, THE Test_Suite SHALL finish with zero failures.
5. WHEN `npm run build` runs in `frontend`, THE Frontend SHALL build without errors.
6. WHEN markup changes break an existing test, THE Test_Suite SHALL be updated to assert the new markup while keeping the original intent of the assertion.
7. THE Test_Suite SHALL include tests for Button, Badge, Modal, Table, Tabs, Toast, Skeleton, EmptyState, StatCard and PageHeader covering rendering, interaction and accessibility attributes.
8. THE Test_Suite SHALL include tests for the theme module covering stored preference, invalid stored value, unavailable `localStorage` and toggling.
9. THE Test_Suite SHALL include tests for the search, sort and pagination logic of the Data_List.
10. THE Test_Suite SHALL include tests for the Login_Page validation, password visibility toggle, pending state and the wrong-credentials message.
11. THE Test_Suite SHALL include tests for the Assistant_Widget covering open, close, suggested question, typing indicator, clear and error.
12. THE Test_Suite SHALL include a test that renders the 404 page for an unmatched path.
