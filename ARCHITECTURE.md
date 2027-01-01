# ARCHITECTURE.md — Quock

How the app's code is layered so that a new screen, or a new device (iPad, iPhone Duo, Mac), is composition, not
hand-writing. Rules every PR follows stay in [AGENTS.md](./AGENTS.md); the look and the frames are in
[DESIGN.md](./DESIGN.md). This file is the target, the guards that hold it, and where we are.

## The levels

Each level imports only from the levels below it. `scripts/check-imports.cjs` refuses an upward import in CI.

```
app/                         routes, thin: read params, pick a screen
  ↓
src/components/<feature>/    screens and feature UI: chat, models, settings, onboarding, system (app-wide states)
  ↓
src/components/layout/       3 · Layouts: where things go, never what they are
  ↓
src/components/patterns/     2 · Components: atoms put together for one job, states built in
  ↓
src/components/ui/           1 · Atoms: each draws one thing
  ↓
src/lib/design/ · src/lib/device/ · src/lib/theme/      0 · Tokens and the device model
  ↓
src/modules/<feature>/  →  src/lib/      logic, stores, repositories, plain helpers (markdown, crypto, geometry);
                                         never import components
```

- **Feature UI** may import `modules/` (hooks, stores, types) and every level from layout down.
- **Layouts, patterns and atoms** never import `modules/`, a feature folder, or a store. They take data and callbacks as
  props; a pattern that needs app state gets it from its caller.
- **`modules/`** never imports `components/`. Modules return intents (what happened); the screen decides what opens.
- **`lib/`** never imports `modules/`.
- **Views never touch `lib/db`** except for row types; reads and writes go through a module hook or repository. The
  root layout (`app/_layout.tsx`) is the one place that wires infrastructure providers such as the database.
- **Feature modules** import each other in one order only: `auth` → `models` → `chat` → `settings` (a later one may import an
  earlier one, never the reverse); no two folders import each other. `scripts/check-imports.cjs` checks it.

### 0 · Tokens and the device model

- `src/lib/design/tokens/` (see AGENTS.md › Design system): `foundation.ts` holds the closed steps (radius, size, space, icon,
  stroke, opacity, motion, shadow, z-layer, text-scale caps); component files reference a step before adding a number.
- **One Dynamic Type strategy.** `useTextScale()` from `src/lib/device/` is the only reader of the font scale. A token with
  accessibility sizes carries an `ax` override (`{ ...regular, ax: { … } }`) picked by `isLarge`, holding only the keys that
  change under the regular names (no `*Grow` deltas, no separate `fooAx` group); text caps are named
  steps of `textScaleCap` in `foundation.ts` (`largeTitle`, `navTitle`, `control`, `menu`, `badge`, …), passed as
  `Text`'s `cap`, never a literal `maxFontSizeMultiplier`. An `ax`-only key is allowed when the regular state has no
  value: a floor (`listSection.ax.bodyGap`) or a cap (`attachPanel.ax.maxHeightRatio`).
- **Two disabled tiers:** `opacity.disabled` (0.45, controls, as the frames draw them) and `opacity.disabledIcon` (0.28,
  icon actions, `Pressable isIconAction`); the search field keeps the 0.55 its frames draw. One hit-target size,
  `size.hitTargetMin` (44): an atom drawn smaller pads up to it with `hitSlop` (`IconButton`, `Switch`).
- **Values per size class.** A token that changes with the device is `{ compact, regular }` (Mac and Duo only where the
  frames differ), resolved by `useLayoutMetrics()`. A component never branches on the device itself.
- `src/lib/device/` is the only place that reads the window, the safe area, `Platform`, or native capability:
  - `resolveLayout(input)` is pure and table-tested against every row of DESIGN.md › Devices. Input: window, insets, the top an iPad's
    window controls take, rail (the Duo's trailing rail, read from the trailing safe-area inset), size class, idiom (phone, pad, mac), pose (kind and fold rect), pointer,
    hardware keyboard, and whether the person hid the sidebar. Output: sidebar
    mode (overlay, tiled), the content pane and reading column, bar placement, regions for the display (menus), reading,
    composer, alerts, toasts and sheets, modal and form-sheet sizes. Per-size-class values live in
    `src/lib/design/tokens/layout.ts`; the size class splits at 600pt, so the Duo's inner portrait (669) is regular.
  - `DeviceProvider` (one per window) computes it; `useDevice()` and `useLayoutMetrics()` read it.
  - `deviceNoun()` names the device in copy ("iPhone", "iPad", "Mac"); no string hard-codes one.
  - Code outside `lib/device` and `layout/` asks `lib/device/platform.ts` (`isIOS`, `isAndroid`), never `Platform`.

### 1 · Atoms (`src/components/ui/`)

Each draws one thing and owns its accessibility (role, label, large text, hover and focus on pointer devices).

`Text` · `Heading` · `Label` · `Stack` · `HStack` · `AnimatedStack` (`AnimatedHStack` and `AnimatedStack`) ·
`AnimatedText` (size or ink moves on the UI thread) · `Icon` ·
`Pressable` · `Button` · `IconButton` · `Switch` ·
`SegmentedControl` · `PillToggle` · `SearchInput` · `TextField` · `Tag` · `Link` · `Avatar` · `Spinner` · `ShimmerText` ·
`GlassOrb` (on iOS 26+ it renders `SystemGlassOrb`, the system material; nothing else renders that one) · `Tile` (`variant` card or fill) · `HueTile` (a glyph over its hue's wash) · `Backdrop` (an overlay's scrim) · `SignatureAura`

Glass motion hooks sit beside them: `useGlassPull` (press swell and pull), `useSwap` (one face for another), `useLensDrag` and `useLensLook` (the switch and segment lens).

`Link` takes `tone` (accent, muted) and `isInline` for a link inside a sentence; its glyph follows its text. `Text`'s `className` is layout only (flex, self, margin, padding, text-align); ink, family, weight and size are
`tone`, `variant`, `weight` and `isMonospaced` (check-ledger `text-type-class`). `variant="code"` is the monospaced body.

- **One vocabulary.** `size` (`sm`, `md`, `lg`; `ax` grows automatically), `tone` (`default`, `muted`, `accent`,
  `destructive`), `variant` for shape, booleans `is…`/`has…`, `isOpen` for anything that opens, `onPress` for a press. A prop forwarded unchanged to an RN input keeps RN's
  name (`autoFocus`).
- No react-native `Text`, `Pressable` or `TouchableOpacity` outside `ui/`; no `<Text className="font-sans …">` or
  `flex-row` + `gap` written by hand in feature code: that is `Text`/`Heading` and `HStack`/`Stack` (gaps from the closed `space` scale).

### 2 · Components (`src/components/patterns/`)

Atoms put together for one job. Loading, error and empty are built in, not branched by hand.

`RowFrame` (the shared list/model/chat frame: slots, separators, press feedback, AX value placement and an optional swipe
wrapper) · `ListRow` and `Row` presets over it (every preset forwards its ref; list `sm`/`md`/`lg`, card, fact, notice,
sheet, drawer, profile; `preset="notice"` is the informational row that replaced ListRow's `isNotice`) · `Section` ·
`ToastCapsule` (`layout/ToastViewport` places it) · `StateView` · `AsyncContent` · `Skeleton` · `DeferredSpinner` · `Menu` (`layout/MenuLayer` places it) +
`MenuBar` · `ConfirmDialog` · `ActionSheet` (the cards; `layout/ActionSheetPresenter` presents them) · `Chip` (filter,
source, disclosure) · `InlineNote` · `OrbButton` (round, or a labelled capsule)

- `AsyncContent` takes `{ status, data, error, retry }` from `toAsyncStatus()` (`src/lib/hooks/asyncStatus.ts`), a `loading`
  shape, `failed(error, retry)` and `empty` + `isEmpty`; it draws `Skeleton`, `StateView` or the children. A screen never
  writes `isLoading ? … : error ? … : …`. `StateView` has one `layout`: `screen`, `drawer`, `sheet` or `inline`;
  `DeferredSpinner` is the one 450ms-deferred spinner.
- The inventory is searched before a new pattern is made; a second copy of a pattern fails review.

### 3 · Layouts (`src/components/layout/`)

Where things go. Every region is specified per size class from `useDevice()`.

| Layout | Slots | Used by |
| --- | --- | --- |
| `AppShell` | sidebar, content; the content keeps one tree position in every sidebar mode; `Drawer` draws the sidebar in all of them (`isPinned` when it sits beside the content: no slide, scrim or edge pull) | the chat routes |
| `ReadingColumn` | children; `surface` (thread, composer) or `inset` grows the box by what the children pad or bleed | thread, composer, the + panel |
| `OverlayHost` + `Presenter` | `OverlayHost` (one per window, and one inside a presented `FormSheet`: the window's toasts, and the count of presented sheets, which host their own) + `Presenter` (the one `<Modal>`); `Sheet` asks `choosePresentation` for a bottom sheet or, on regular width, a centred modal; `ConfirmDialog` reads `regions.alert` itself | every overlay |
| `FormSheet` | children; on regular width a centred card (`formSheet`), over a scrim when it opens over the chat, and inside it `CardDeviceProvider` hands the pages the card as their device; on compact it only fills the page | Settings |
| `ChatScreen` | banner, thread, composer, overlays; geometry from `regions.reading` and `regions.composer` | conversation and Home |
| `ScrollPage` | nav (leading, title, trailing), body, a pinned footer; insets, edges and fades built in | `SettingsPage`, `OnboardingPage` (column 540 regular, 416 Mac) |
| `SheetPage` | pinned header, full-width scrolling body, edge fades: the inside of a sheet | model picker, sources |
| `SheetListPage` | `SheetPage` around a virtualized list | the on-device library |
| `NoticeScreen` | `header` + `StateView` content | system states |

The pieces these are built from also live in `layout/`: `Drawer`, `Sheet` + `SheetHeader`, `MenuLayer`,
`ActionSheetPresenter`, `ToastViewport`, `FloatingHeaderView`, `ScrollEdgeBlur` and `Unfold` (a surface that grows
out of the control that opened it and folds back into it: the + panel). The Chats list has no layout of its
own: it is `chat/ChatHistoryView` (with `ChatHistoryList`) inside the `AppShell` sidebar.

A screen picks a layout and fills its slots; it does not compute insets, header offsets or edges.

**UI state.** The UI stores (`shell` for the sidebar flags and the window's `activeChatId`, written by the chat route;
`overlay` for what is open) are made per window by
`createWindowStores` under `WindowStoresProvider`. The overlay store is one union, so opening an overlay closes the one
before it, and it never stores a module's pending intent (later turns stay a module intent the screen shows).
One `ChatOverlays` at a time (mounted by the root layout, or by the Settings route while it is presented over the window) presents the store's picker, More
menu, Sources and photo; the excerpt menu stays on `ChatScreen`, which anchors it. `isSidebarOpen` only means something for a drawer or an overlay; readers that act on the page use `useIsSidebarOver()`.
Conversation flows live in `useConversationActions`, `useComposerSend` and `useChatRowActions` (tested) and
`useModelPicker` (tested, its rules in `models/lib/modelPicker`); commands shared by the header, row
menus, key commands and, later, the Mac menu bar live in one table, `useChatCommands`. A screen calls actions, it does
not re-implement guards.

## Guards (ledgers only go down)

Each runs in CI and fails with a sentence that names the fix. A ledger starts at today's count, and a guard whose count
reaches zero drops its ledger and fails on any hit (check-imports has none); a PR that lowers a
count updates the ledger in the same commit.

| Guard | Script |
| --- | --- |
| Import direction, views reading `lib/db`, modules importing UI, the module order | `node scripts/check-imports.cjs` |
| A hook of `components/mac` called from shared code: that folder is empty in every other build | `node scripts/check-imports.cjs` |
| react-native `Text` and `Pressable` (and gesture-handler's) outside `ui/`, its `Touchable*`, `Dimensions` and a default import anywhere; window, inset or `Platform` reads outside `lib/device` and `layout/`; `Modal` outside `layout/Presenter` | ESLint `no-restricted-imports` |
| Hand-written patterns (styled `<Text>`, numeric `style`, `label` (#000) as an ink) | `node scripts/check-ledger.cjs` |
| Hand-written `flex-row` + `gap` (hard at zero, with no ledger) | `node scripts/check-ledger.cjs` |
| Files over 300 lines, device reads, `<Modal>` outside `Presenter`, copy that names a device | `node scripts/check-ledger.cjs` |
| Every DESIGN.md device has a `resolveLayout` test case, named exactly as its DESIGN.md › Devices row | `node scripts/check-ledger.cjs` |
| Unused design tokens; stale generated tokens; the screen catalogue | `design/scripts/check-tokens.cjs` · `export-tokens.cjs --check` · `catalogue.cjs --check` |

## Phases

Each phase is small PRs into `feat/redesign`; iPhone pixels do not change (checked frame by frame with the compare
tool) except for the visible changes listed under Decisions. Status is updated here as phases land.

| Phase | Content | Status |
| --- | --- | --- |
| P0 · Safety net | the guards above at today's counts; dead code out; dev previews out of the shipped bundle; shared share/rename logic; the two upward `ui/` imports and the six folder cycles fixed | done |
| P1 · Device model | `src/lib/device/` with its table test; `DeviceProvider`; `useTextScale`; `ReadingColumn`; `deviceNoun()`; every window, inset, font-scale and Platform read on `lib/device` | done |
| P2 · Atoms | `Text`, `Heading`, `Label`, `Stack`, `HStack`, `Icon`; one vocabulary; `ui/` re-tiered; codemods over feature code (styled Text 124 → 0) | done |
| P3 · Components | `patterns/`: `StateView`, `AsyncContent`, `Skeleton`, `ActionSheet`, `RowFrame` + `Row` presets, `Chip`, `InlineNote`, `Link`, `OrbButton` (done) · adoption at every site (in progress: the pattern ledger still holds the numeric `style` sites; hand-written `flex-row` + `gap` is hard at zero) | in progress |
| P4 · Layouts and logic | `ChatScreen` + `useConversationActions`; `ui.store` split into per-window `shell` and `overlay` stores; the `ScrollPage` family (`SettingsPage`, `OnboardingPage`, `SheetPage`); `OverlayHost` + `Presenter`; `AppShell` | done |
| P5 · Devices | iPad (`supportsTablet`, form-sheet Settings), then iPhone Duo (pose, fold, rail), then Mac (menu bar, hover, commands). `resolveLayout` already models every DESIGN.md device; iPad and the Duo's poses, fold and rail are built (`feat/ipad-duo`); Mac is in progress (`feat/mac`) | in progress |

## Decisions

- **Size class, not orientation, except where the frames say otherwise:** the iPad frames tile the sidebar in landscape
  and lay it over the content in portrait; the frames win. A landscape window that would leave the page under 390 lays it over too.
- **Mac** is a Mac Catalyst target of this app, Mac idiom at 100%, with an interface of its own: screens in
  `src/components/mac/`, never the iPad's stretched, over the same hooks, stores and repositories. Each window is one React
  surface; Settings and Models are windows of their own without Expo Router. `modules/mac-shell/` holds what only UIKit reaches: toolbar,
  menu bar, windows.
- **Mac backend**: one resolver picks the installed Ollama or the signed cloud client per request (AGENTS.md rule 3); code
  above `lib/api` never names a host.
- **Mac and SDK upgrades**: before React Native 0.89.1 its prebuilt frameworks need a repair to be signed for Catalyst,
  and packages rarely test it: an upgrade is not done until the Mac build is signed and runs.
- **`inlineRem` stays 14** for now: moving to 16 would line Tailwind's scale up with iOS points (85% of today's spacing
  tokens would match a stock class, against 15%) but changes the spacing variables in `quock.fig`. Open for the maintainer.
- **Previews** stay as a dev tool (`src/components/dev/`), loaded only in development builds, never by shipped code.

**Visible changes this refactor made on purpose** (each moves the app toward its frames or its behaviour spec):

- Primary ink in Light is `foreground` #1C1C1E, the design's `--q-label`, not `label` #000 (rows, menus, buttons, alerts,
  the user bubble).
- Disabled icon actions (reply actions, the versions pager, `GlassOrb`) draw at `opacity.disabledIcon` 0.28, the
  frames' 28%, where `Pressable`'s own 0.45 used to win.
- A long-press on a row that opens a menu plays the Medium haptic (Memory facts, Sources), as the behaviour spec asks.
- The model cards (`FamilyCard`, `AppleIntelligenceCard`) are outlined at 1pt, and the Apple Intelligence card presses
  with the row highlight instead of a scale, as the frames draw them.
- The thread's text sits 16pt from the edge on iPhone, as every conversation frame draws it (it was 14).
- The composer's keyboard comes back when a sheet closes, the older-turn action sheet included (70-system behaviour
  spec).
- One overlay is open at a time: the overlay store is one union, so opening one closes the one before it.
- A branch waits for a starting Continue as well as for a stream (`useConversationActions`' busy rule).

## Next

Gaps reviewers found that P5 has to close:

- Per-window unread and toasts: `useUpdateReplyUnread` asks only the sending window's `activeChatId`, and
  `toast.store` is one global queue that every window's `ToastViewport` draws.
- `inlineRem` (above) is still open.
