# DESIGN.md — Quock

How Quock looks, why, and where each design piece lives in code. The frames in `design/quock.fig` are the spec; this
file holds the decisions and the maps. Code rules stay in [AGENTS.md](./AGENTS.md).

| To… | Read |
| --- | --- |
| Understand a decision, a device layout, where a design class lives in code | this file |
| Look up one screen: its spec, code target, components, build status | [design/SCREENS.md](./design/SCREENS.md) (generated) |
| Implement screens | `/design-implement <area>` → [.agent/commands/design-implement.md](./.agent/commands/design-implement.md) |
| Edit or build the design file | [design/README.md](./design/README.md) |

**Status**: the iPhone redesign is in progress on `feat/redesign`: tokens, atoms, header, Home, composer, drawer, model picker, settings and first run follow the frames. iPad and Duo follow on `feat/ipad-duo`, the Mac (its own design, `*.mac.html`) on `feat/mac`. The model recommendations file is still ahead of the code. AGENTS.md §Design system describes what ships. When a frame contradicts an AGENTS.md rule, surface it and update AGENTS.md before the code
(AGENTS.md §When the docs and the code disagree).

**North star**: open → pick a model → type → streamed answer, in three taps. Native iOS 27 first: a system behaviour
beats a custom one. Restraint over decoration.

## Decisions (settled)

**Color**
- Apple systemBlue (`primary`) marks everything tappable. Toggles are green, destructive is red, neutrals are untinted.
- Signature **Aqua Splash** (`signature` #85CED1, `signatureInk`) shows only as light, in both themes: the aura behind
  the bear and live marks (`--q-live`). Never text, fills, controls or the user bubble.
- Dark: sheets, sidebar and dialogs sit on `surface-raised*` so they separate from the black page. Sheet scrim 0.48 in
  Dark (0.2 in Light).

**Structure**
- Header: Chats orb · model pill · [More | New chat]; on a new chat until its first message is sent (a draft or attachment included), a profile orb in place of the capsule, on every layout, tiled sidebar included. Settings opens from the profile row in the drawer or sidebar, or from that orb.
- Messages: reading column 672 max, user bubble 300 max on iPhone (every frame draws it), 480 on regular width. Margins 16 compact, 20 regular.
- Actions under messages are **icons only**. Reply: Copy · Retry · Branch · Share, with a versions pager. User: Copy ·
  Edit. An icon means tap; information is plain text; a disabled icon is at 28% opacity.
- Native text selection (no custom select mode): `modules/native-text/` draws replies in a UITextView so iOS owns
  handles, edit menu (Deep Dive, Search the Web after the system items), link menu and message menu. Unbuilt until a
  device build; Android keeps the old excerpt menu. Undo toast instead of delete alerts. One toast shape, below the header, on thick glass.
- Toasts: `65-toasts.html` is the catalogue for glyph, size, padding, copy and action; the 60/70 frames that differ are
  older drafts. Success takes `circle-check` (as the 60/70 frames and the device pages draw it), at the catalogue's 20pt
  and the other tones' stroke. Strings live in `src/lib/hooks/toastCatalog.ts`, system toasts in `systemToasts.ts`, a
  send's notices in `src/modules/chat/lib/sendNotices.ts`.
- On an empty new chat More holds Rename… alone (nothing to share, pin or delete); on a page with no chat (an unknown
  link) More is dimmed while New chat stays live.
- Sheets: × on the leading edge. A sheet on compact width is a centred modal on regular width, the model picker included.
- First run: Welcome → Consent (Memory switch, "Use On-Device Only") → Home.

**Content**
- Model picker shows real data only: `/api/tags` (models with the `completion` capability), Ollama's recommendations,
  `/api/show` for context, plus a bundled file from ollama.com (description, usage tier, Popular order). No Recents, no
  "Try this".
- Cloud tab: the model in use is one row of its own on top (In use, or Default in Settings), never repeated in Suggested
  by Ollama or More models below, so no row shows a check; a filter or a search keeps that row only while the model in use matches.
- The header's model pill keeps to one line: a long name takes room from the side slots, then ends in "…".
- No Ollama logo or mascot anywhere in the app. Provider logos only identify a provider's models. No Apple logos.
- Icons: Lucide, in the design and in code (`lucide-react-native`).

## Devices

| Device | Frame (pt) | Layout |
| --- | --- | --- |
| iPhone 17 / 18 Pro | 402 × 874 | Compact. Drawer slides over. The reference for every other device. |
| iPhone Pro Max | 440 × 956 | Same layout as iPhone, wider column. |
| Duo, closed (outer) | 466 × 678 | iPhone layout on 382 + an 84 side bar on the trailing side. No top inset. The system takes the side bar down to 174; controls from 186. Upright only. |
| Duo, open landscape | 951 × 669 | Sidebar tiled, 84 side bar (system down to 124, controls from 136), no top inset. Folded like a book: content in two halves around the fold, everything presented on the trailing half. |
| Duo, open portrait | 669 × 951 | Horizontal bars, top inset 82, no side bar. **Tabletop** (half folded on a table): reading content on top; composer, keyboard and sheets on the base; alerts and toasts on top, except a toast over a card. Nothing interactive in the fold. |
| iPad mini | 744 × 1133 (new mini 756 × 1158) | Portrait: sidebar over the content. Landscape: sidebar tiled. |
| iPad Pro 11" | 834 × 1210 (1210 × 834) | As iPad mini. Model modal 600 × 760. |
| iPad Pro 13" | 1032 × 1376 (1376 × 1032) | As iPad mini. Settings form sheet 540 × 620. Model modal 620 × 780. |
| Mac | 1280 × 800 drawn; opens at 1080 × 760, min 520 × 440. Models window 760 × 560, min 560 × 400 | A design of its own at Mac idiom: floating sidebar 240, column 640, 52 toolbar, system menus and alerts, body 13 and replies 14. |

Safe areas, measured in the iOS 27.2 simulator: Duo bottom 34, fold 455.5 to 495.5 (its 20 margins included, only while
half open); iPad top 32, bottom 20. Still placeholders: keyboard heights.

- iPad 13" landscape, Duo closed and Duo open landscape draw every iPhone screen, taken from the iPhone frame itself; a
  state not drawn elsewhere inherits it. No pose may hold a control that the others lack.
- Side bar: round controls only, never text. Back or Chats first, then New chat · More (or the profile orb), 12 apart,
  centred with the camera and clock: 48 from the trailing edge closed, 48.5 in open landscape.
- Regular width: model picker = modal; Settings and Sources = form sheet; action sheets = iPhone's cards at 370, centred;
  the attach panel stays 370, on the composer's leading edge.
- iPad window: everything starts below the system's window controls (UIKit's vertical corner margin, 53), cards
  included; that strip shows only the page. Full screen adds nothing.
- The sidebar tiles only in a window wider than tall that leaves the page at least 390; otherwise it lies over the page.
- Duo folded like a book: the composer reaches 4 past its column each side, as on iPhone, so + and send fit beside both
  toggles; where they still do not fit, the row wraps.
- Mac: nothing comes from the iPad frames. The kit in `v2/mac.css` holds every size; toolbar, menus and alerts are the system's.
- Mac: choosing a model is a menu, managing models is a window of its own (⌘2); the composer says where the reply comes from.
- Mac: the main window is only chats. Its sidebar holds search and chats; its toolbar always ends with Share and New Chat, then Profile apart, dimmed when they cannot act, never removed.
- Mac: Profile is a menu (the account, Manage Models…, Settings…, Sign In… or Sign Out…), never a direct way to Settings.
- Mac: Settings is a window (Quock › Settings… ⌘,); Ollama is named only where it matters, and never shown with its logo.
- Mac: toasts stand above the composer; undo beats an alert, and an alert is for what cannot be undone.
- A page's bottom fade is 150; inside a card it is 60, about one row.
- A toast raised over a card sits in it: centred, 8 under its title row, 420 wide at most, 16 kept each side.
- Photo viewer: in a book the photo crosses the fold and its bar keeps to the trailing half; on a table photo and bar
  stand in the top half, and the base stays black.

## Done means

A screen is built when it matches its frame at 1:1 in Light and Dark, Dynamic Type holds, every icon has a VoiceOver
label, and its code carries the marker `// design: <file>#<id>`. It is verified only when the maintainer has checked it
in the simulator on a `needs-device` PR. Values the tokens lack go into their design file first (`colors.cjs`,
`tokens/`, `motion.ts` or `tailwind.config.js`); a token used for the first time (`surface-raised*`, `signature*`)
also gets its class in `tailwind.config.js` and its variable in `src/lib/theme/ThemeContext.tsx`.

## Code targets

Where each area of the design lives. A frame's comment can name another target on a line `Code: <path>`.

| Area | Code |
| --- | --- |
| `Onboarding` | `app/login.tsx` → `src/components/onboarding/`: `WelcomeScreen` (Welcome), `ConsentFlow` → `ConsentScreen`, `ConsentFooter`, `PromiseCard` (Consent and sign-in). The launch frame is the native launch screen (`expo-splash-screen` in `app.json`, the page colour only) and `LaunchOutline`, which fills in over it. |
| `Home` | `app/c/[chatId].tsx` → `ChatHome` on `ChatScreen` with an empty chat: `EmptyState`, `Composer` (`ComposerView`, `AttachPanel`, `AttachmentStrip`); the photo viewer is `PhotoViewer`, presented by `ChatOverlays` (mounted by `app/_layout.tsx`). `app/c/index.tsx` only creates the chat and replaces itself with it. |
| `Conversation` | `app/c/[chatId].tsx` → `ChatHome` on `ChatScreen`: `MessageList`, `UserMessage`, `AssistantMessage`, `Composer` |
| `Model` | `src/components/models/ModelPickerSheet.tsx` |
| `Chats`, `Sidebar` | `src/components/chat/ChatHistoryPanel.tsx` (→ `ChatHistoryView`) as the sidebar of `AppShell` in `app/c/_layout.tsx` (a drawer on compact width, a tiled sidebar on regular width) |
| `Settings` | `app/settings/*`, one route per pushed page → `SettingsRoot`, `AccountPage`, `TextActionsView`, `TextActionEditPage`, `MemoryView`, `AiDataView`, `AboutView`, `OllamaView` in `src/components/settings/`, each drawn on `SettingsPage` (a form sheet on iPad) |
| `Overlays` | the screen that opens the menu, dialog or selection (`ConfirmDialog`, `ExcerptMenu`) |
| `Toasts` | `src/components/patterns/Toast.tsx` · `src/components/layout/ToastViewport.tsx` |
| `System` | flow and behaviour boards: `app/_layout.tsx` and the screens they describe |
| `Components` | `src/components/ui/` · `src/components/patterns/` · `src/components/layout/` |
| `Mac` | every Mac frame: `src/components/mac/`, over the same hooks and stores; toolbar, menus, alerts and the Settings and Models windows through `modules/mac-shell/` |
| `Menu bar` | the Mac's menu bar, from `useChatCommands` through `modules/mac-shell`; iPad's has no code yet, ask before building |

## Design classes → code

Every `q-*` class family in `design/v2/v2.css`, every Mac kit tag, and the code that draws it. Reuse these; never build a parallel version.
A family that is missing here stops `/design-implement` until the maintainer approves a row.

| Design | Code |
| --- | --- |
| `kit-mac-window`, `kit-mac-toolbar`, `kit-mac-menubar`, `kit-mac-menu`, `kit-mac-alert`, `kit-mac-tooltip` | drawn by the system, asked for through `modules/mac-shell/`; never rebuilt in React |
| `kit-mac-sidebar`, `kit-mac-composer`, `kit-mac-chip`, `kit-mac-hero`, `kit-mac-actions`, `kit-mac-step`, `kit-mac-notice`, `kit-mac-toast`, `kit-mac-table`, `kit-mac-filter`, `kit-mac-foot`, `kit-mac-download`, `kit-mac-suggestion`, `kit-mac-fact`, `kit-mac-settings`, `kit-mac-group`, `kit-mac-sheet`, `kit-mac-popover`, `kit-mac-button`, `kit-mac-first-run`, `kit-mac-finding`, `kit-mac-promise`, `kit-mac-blank` | `src/components/mac/`, over the same hooks and stores as the other devices |
| `kit-mac-pointer` | no code: the pointer, drawn for reference |
| `q-orb` | `GlassOrb` (glass only on floating controls) |
| `q-btn` | `Button` (`q-btn-primary` → primary, `q-btn-danger` → secondary with `tone="destructive"`: a red label on the neutral fill; `q-btn-sm` → size `sm`; the borderless accent label and `q-link` as a button → plain; the pill on the card surface, Sign Out → card (with `tone="destructive"` for the red label); a leading glyph through `icon`) |
| `q-icon` | `q-icon-btn` → `IconButton`; `q-icon-actions` → the action row of `UserMessage` / `AssistantMessage`; `q-icon-box` → the leading icon of `ListRow` |
| `q-circle` | `IconButton`, extended with its round 32 pt solid-fill `variant="circle"` (close and back inside sheets and pages) |
| `q-toggle`, `q-knob` | `Switch` |
| `q-seg` | `SegmentedControl` |
| `q-search` | `SearchInput` |
| `q-avatar` | `Avatar` (`isRaised` is the Settings profile disc) |
| `q-row`, `q-chevron`, `q-hue` | `ListRow` (disclosure chevron included; `iconTint` draws the tinted leading icon; `renderGlyph` puts a brand mark or the bear in the same tile; `isValueBadge` draws the value as a capsule, Plan) |
| `q-card`, `q-section` | `Section` (its label, grouped card and footer, a string or a node; `isRaised` on a sheet or the drawer) |
| `q-link` | inline link text in `primary`; a whole row that links is `ListRow` |
| `q-notice` | an informational row with a leading icon and no action (`Row preset="notice"`); with actions under it (a failed reply's card: `q-circle` glyph, `q-btn`s) → `ReplyNotice` |
| `q-sheet`, `q-grabber`, `q-scrim` | `Sheet` + `SheetHeader` (scrim, detents and grabber belong to `Sheet`; the grabber only on a sheet with more than one detent; `layout="floating"` is a small fixed card riding the keyboard, Edit Fact; `layout="bare"` hosts an action sheet's own cards: `ActionSheet` through `ActionSheetPresenter`, Clear chats and the older-turn choice) |
| `q-dialog` | `ConfirmDialog` |
| `q-toast` | `ToastCapsule`, placed by `ToastViewport` |
| `q-menu` | `Menu` (rows with a trailing glyph, the check column of a picker, the title line, the destructive group after the band) placed by `MenuLayer` (backdrop, lifted preview, anchoring, dismissal); the edit-menu bar (`q-menu flex-row`) → `MenuBar`. Menus iOS draws itself (`modules/native-text`) stay native; `Menu` draws their fallbacks |
| `q-header`, `q-pill` | `FloatingHeaderView` (`layout/FloatingHeader.tsx`) with the model pill, wired by `ChatHeader`; `q-pill-toggle` → the Search / Thinking toggles of `Composer` |
| `q-composer`, `q-send`, `q-placeholder` | `Composer` (`TextField` inside) |
| `q-panel`, `q-action` | the "+" panel: `AttachPanel` / `AttachPanelView` (`AttachSheet.tsx`), its `AttachTile`s and `ThinkingRow` (`AttachSheetRows.tsx`) |
| `q-thread` | `MessageList` |
| `q-bubble` | `MessageBubble` with `role="user"` draws the bubble (color, radius, max width); `UserMessage` holds its text, actions and edit |
| `q-reply` | `AssistantMessage` |
| `q-thinking` | `ThinkingBlock` (`ThinkingIndicator` while live) |
| `q-code` | `CodeBlock` |
| `q-chip`, `q-chips` | `AttachmentChip` in the composer; elsewhere `Chip` (`filter` for the picker's filters and an in-use model's capabilities, `source` for a reply's sources, `disclosure` for the thinking chip that opens its steps) |
| `q-drawer` | `Drawer` (inside `AppShell`) + `ChatHistoryPanel`; `q-drawer-row` → `ChatRow` |
| `q-model`, `q-logo`, `q-meter`, `q-tag`, `q-filter` | `ModelPickerSheet` (model rows, provider logo, usage meter, tags, filter chips) |
| `q-progress` | `OnDeviceLibrary` (`OnDeviceDownloadSection.tsx`) |
| `q-hero`, `q-greeting` | `ChatHome` / `EmptyState` (the greeting) |
| `q-tile` | `Tile` (`BearTile` for the bear: Welcome, Consent, Home, About; a state's icon square in the drawer and the model sheet) |
| `q-edge` | `ScrollEdgeBlur` (the scroll edge under header and composer; `variant="hard"` is a pushed page's frosted nav band, `variant="fade"` the page-colour wash alone) |
| `q-nav`, `q-page` | `SettingsPage`, a pushed Settings page (back orb and a static centred title, capped at accessibility sizes); in the card of regular width (`FormSheet`) the first page has Done on the trailing edge instead |
| `q-status`, `q-key`, `q-keyboard`, `q-keyrow` | no code: the system status bar and keyboard, drawn for reference |
