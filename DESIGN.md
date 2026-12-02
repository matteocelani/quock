# DESIGN.md — Quock

How Quock looks, why, and how to turn the design into code. The frames in `design/quock.fig` are the spec; this file
is the map. Code rules stay in [AGENTS.md](./AGENTS.md); how to build the file is in [design/README.md](./design/README.md).

**Status**: the iPhone redesign is in progress on `feat/redesign`: tokens, atoms, header, Home, composer, drawer, model picker, settings and first run follow the frames. Branch/versions, the model recommendations file, native text selection and iPad, Mac and Duo are still ahead of the code. AGENTS.md §Design system describes what ships. When a frame contradicts an AGENTS.md rule, surface it and update AGENTS.md before the code
(AGENTS.md §When the docs and the code disagree).

**North star**: open → pick a model → type → streamed answer, in three taps. Native iOS 27 first: a system behaviour
beats a custom one. Restraint over decoration.

## Where things are

| Path | What |
| --- | --- |
| `design/quock.fig` | The design file (OpenPencil or Figma). Generated: never edit it in the app (one exception, text styles: design/README.md › Known gaps). |
| `design/v2/*.html` | Source of every frame. `v2.css` = components, `kit.css` = device frames. |
| `src/lib/design/`, `tailwind.config.js` | Tokens: colors, numeric tokens and motion; type ramp and spacing. The design file's variables carry the same names. |
| `design/assets/providers/` | Model provider logos (lobe-icons, MIT). |
| `design/bezels/` | Apple device bezels for store images. Local only, git-ignored (see the end of this file). |

## Reading the file

- **Pages**: Tokens · Logos · Layout (device rules) · Components · iPhone (ends with the flow and behaviour boards) ·
  iPhone Duo · iPad · Mac · App Store.
- Every page has a **Light** canvas on top and a **Dark** one below: the same layers in the other mode.
- One row = one source file (its `<title>`). One frame = one screen, named `Area · state` (`Conversation · streaming`).
- Layer names say what a thing is (`Composer`, `Model`, `Reply actions`). Colors and sizes are bound to variables:
  `label-secondary` → `text-label-secondary`, spacing `4` → `p-4`, `sheetPrimitive/cornerRadiusTop` → `tokens.ts`.
- A state that isn't drawn for a device inherits the iPhone one. Don't invent new states.

## Decisions (settled)

**Color**
- Apple systemBlue (`primary`) marks everything tappable. Toggles are green, destructive is red, neutrals are untinted.
- Signature **Aqua Splash** (`signature` #85CED1, `signatureInk`) shows only as light, in both themes: the aura behind the bear and live marks
  (`--q-live`). Never text, fills, controls or the user bubble.
- Dark: sheets, sidebar and dialogs sit on `surface-raised*` so they separate from the black page. Sheet scrim 0.48 in Dark (0.2 in Light).

**Structure**
- Header: Chats orb · model pill · [More | New chat]. Settings opens only from the profile row in the drawer or sidebar
  (Mac: also Quock › Settings… ⌘,).
- Messages: reading column 672 max, user bubble 480 max (Mac 370). Margins 16 compact, 20 regular.
- Actions under messages are **icons only**. Reply: Copy · Retry · Branch · Share, with a versions pager. User: Copy · Edit.
  An icon means tap; information is plain text; a disabled icon is at 28% opacity.
- Native text selection (no custom select mode): `modules/native-text/` draws replies in a UITextView so iOS owns handles, edit menu (Deep Dive, Search the Web after the system items), link menu and message menu. Unbuilt until a device build; Android keeps the old excerpt menu. Undo toast instead of delete alerts. One toast shape, below the header.
- Sheets: × on the leading edge. Model picker = sheet on compact width, centred modal on regular width.
- First run: Welcome → Consent (Memory switch, "Use On-Device Only") → Home.

**Content**
- Model picker shows real data only: `/api/tags` (models with the `completion` capability), Ollama's recommendations,
  `/api/show` for context, plus a bundled file from ollama.com (description, usage tier, Popular order). No Recents, no "Try this".
- No Ollama logo or mascot anywhere in the app. Provider logos only identify a provider's models. No Apple logos.
- Icons: Lucide, in the design and in code (`lucide-react-native`).

## Devices

| Device | Frame (pt) | Layout |
| --- | --- | --- |
| iPhone | 402 × 874 | Compact. Drawer slides over. |
| Duo, closed | 466 × 678 | iPhone layout on 402 + a 64 rail on the trailing side (camera 36 on top, vertical status bar, controls). |
| Duo, open landscape | 951 × 669 | Sidebar tiled. Folded like a book: content in two halves around the fold, alerts on the trailing half. |
| Duo, open portrait | 669 × 951 | Horizontal bars. **Tabletop** (half folded on a table): reading content on top; composer, keyboard and sheets on the base; alerts and toasts on top. Nothing interactive in the fold. |
| iPad mini / 11" / 13" | 744 × 1133 · 834 × 1210 · 1032 × 1376 | Portrait: sidebar over the content. Landscape: sidebar tiled. Settings form sheet 540 × 620. Model modal 600 × 760 (13": 620 × 780). |
| Mac | 1280 × 800 window | Sidebar tiled, menu bar, toolbar holds only New chat. Model sheet 480 × 560. |

No pose may hold a control that the others lack. Values marked **MEASURE** in the frames (Duo rail 64, fold 41,
keyboards, Duo inner status bar 30, Mac title bar 52) are placeholders: confirm them in the Xcode 27.1 simulator.

## Building the UI (for people and AI agents)

1. Find the frame: page → row → `Area · state`. Build Light and Dark from tokens only. Never hard-code hex values.
2. Map classes to components. Reuse; don't create parallel versions.

   | Design | Code |
   | --- | --- |
   | `.q-orb`, header orbs | `GlassOrb` (glass only on floating controls) |
   | `.q-btn` | `Button` |
   | `.q-sheet`, `.q-sheet-head` | `Sheet`, `SheetHeader` |
   | `.q-header`, `.q-pill` | `FloatingHeader` |
   | `.q-composer`, `.q-pill-toggle` | `Composer` |
   | `.q-bubble`, `.q-reply`, `.q-icon-actions` | `UserMessage`, `AssistantMessage` |
   | `.q-thinking`, `.q-code` | `ThinkingBlock`, `CodeBlock` |
   | `.q-drawer`, `.q-drawer-row` | `Drawer`, `ChatHistoryPanel`, `ChatRow` |
   | `.q-model-row`, `.q-seg`, `.q-search` | `ModelPickerSheet`, `SegmentedControl`, `SearchInput` |
   | `.q-dialog`, `.q-toast`, `.q-toggle` | `ConfirmDialog`, `ToastContext`, `Switch` |

3. A value the tokens lack goes into its design file first (`colors.cjs`, `tokens.ts`, `motion.ts` or `tailwind.config.js`), then `node design/scripts/export-tokens.cjs --import`.
   A token the app uses for the first time (`surface-raised*`, `signature*`) also gets its class in `tailwind.config.js`
   and its variable in `src/lib/theme/ThemeContext.tsx`.
4. Wider screens and Duo poses: prefer native containers (split view, toolbars, sheets). They give the Duo rail, fold
   avoidance, iPad sidebar and Mac menus for free; the custom glass header must be adapted to match the frames.
5. Done means: matches the frame at 1:1 in Light and Dark, Dynamic Type holds, VoiceOver labels on every icon.

## Changing the design

- Edit `design/v2/*.html`, then `node design/scripts/build.cjs` (preview one file: `--only <file> --png <dir>`).
- File names: `NN-area.html` → iPhone page; `.duo.html` / `.ipad.html` / `.mac.html` → that device's page; `80–99-*` →
  a sheet with its own page. Shared chrome uses the `<kit-*>` tags in design/README.md.
- Don't run Prettier on `design/v2/*.html` (it breaks text measuring).
- The maintainer decides visual questions. Agents draw 2–4 options side by side and state a preference.

## Bezels (local only)

`design/bezels/<device>/` holds the PNG bezels from [Apple Design Resources](https://developer.apple.com/design/resources/#product-bezels)
(iPhone 18 Pro / Pro Max, iPhone Duo, iPad Pro M5, iPad mini, MacBook Air / Pro M5); `screens.json` gives each PNG's
screen rectangle in pixels. Export a frame at 3× (2× for iPad and Mac) and place it under the bezel. Apple's licence
allows mock-ups of apps for Apple platforms only and forbids redistribution: never commit them. To restore the
folder, download the DMGs again from that page.
