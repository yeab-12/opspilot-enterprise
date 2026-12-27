# UI/UX Design Specification
## OpsPilot Enterprise

## 1. Visual Direction
- **Sidebar:** Deep midnight navy (`#11152A`) with vibrant indigo-violet active pill (`linear-gradient(135deg, #635BFF, #7A6FF0)`), dark organization switcher card, informational upgrade promo block, and light/dark theme switch.
- **Workspace Canvas:** Cool airy off-white (`#F4F6FB`) in Light Mode; deep slate-navy (`#0B0E1E`) in Dark Mode.
- **Surfaces:** Pure white (`#FFFFFF`) in Light Mode; midnight slate (`#14182D`) in Dark Mode with subtle hairline borders (`border-slate-200/80 dark:border-slate-800/80`).
- **Accent Palette:** Brand `#635BFF`, Info `#2563EB`, Success `#16A34A`, Warning `#D97706`, Critical `#DC2626`.

## 2. Typography
- **Display & Headings:** `Plus Jakarta Sans` (weights 600, 700, 800)
- **Body & Controls:** `DM Sans` (weights 400, 500, 600, 700)
- **Monospace / Codes / Metrics:** `JetBrains Mono` with `tabular-nums`

## 3. Navigation & Shell Components
- **Breadcrumbs:** `<Org Name> / <Current View>` rendered inside `<main>` for nested feature views.
- **Global Search:** `Ctrl+K` / `Cmd+K` Command Palette trigger in the sticky top bar.
- **Pending Invite Banner:** Shown in Live Mode when pending invitations match the signed-in user's verified email.
- **Confirmation Dialogs:** Accessible `ConfirmDialog` replaces browser `window.confirm` for destructive actions (project/task/department deletion and invitation revocation).

## 4. Responsive Breakpoints (Verified)
- **Desktop (`1440x900`):** Fixed left sidebar, sticky top bar, multi-column bento dashboard, 3-column project grid, 4-column Kanban, 3-column reports charts.
- **Tablet (`768x1024`):** Collapsible sidebar drawer, 2-column KPI grid, responsive chart containers.
- **Mobile (`390x844`):** Compact top bar with menu toggle, single-column stacked KPI cards and panels, `scrollWidth === innerWidth === 390` (zero horizontal overflow).

## 5. State Completeness
Every view supports: populated state, `LoadingSkeleton` (including lazy route `Suspense` fallback and Live Mode `authLoading` state), `EmptyState`, React `ErrorBoundary`, inline validation errors, and error/success toast notifications (never faking success on failed requests).
