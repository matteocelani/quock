# AGENTS.md — Quock

Single source of truth for any AI coding agent operating on this repository (Claude Code, Cursor, Codex, Gemini, Aider, Continue, …). `CLAUDE.md` imports this file (`@AGENTS.md`), so Claude Code loads it in every session. Slash command procedures live in `.agent/commands/{issue,issue-work,council,commit,pr,code-review,release,design-implement}.md` and read this file at the start of every iteration.

---

## Project

Quock is a community-built client for **Ollama Cloud**. React Native + Expo, iOS + Android, and a Mac app (Mac Catalyst) that also uses the Ollama installed on the Mac. The user signs in with an `ollama.com` account, picks a cloud-hosted model (or a small one that runs on the device itself), and chats with streaming responses. Conversations, and the few facts the model remembers about the user, persist locally in SQLite — the cloud only sees the request currently in flight (the message, its chat's replayed history, and the remembered facts while memory is on).

Quock is **not affiliated with Ollama, Inc.** It is an unofficial third-party client, distributed under MIT with the original Ollama copyright preserved.

**Accounts are optional.** First run is Welcome, then Consent (`app/login.tsx`). Agree & Sign In records consent and opens ollama.com; Use On-Device Only records no cloud consent and sets `settings.store.isOnDeviceOnly`. Without an account everything is scoped to `LOCAL_ACCOUNT_ID` (`""`), every cloud query is gated on `useAuth().isAuthenticated`, and a later sign-in adopts the local chats (`useAdoptLocalChats`). Route rules live in `resolveAuthRoute`.

**Design north star**: open the app → tap a model → type → streamed response, in under three taps from home.

---

## Reading order (mandatory, every task)

Working memory is not persistent across tasks. Re-read at the start of every iteration:

1. This file end-to-end, and [`ARCHITECTURE.md`](./ARCHITECTURE.md) when the task adds or moves UI code (levels, import direction, device model).
2. The file the task touches end-to-end, plus its immediate consumers (`grep -rn "SymbolName"`).
3. The slash command procedure when invoking `/issue`, `/issue-work`, `/council`, `/commit`, `/pr`, `/review` or `/design-implement` — `.agent/commands/{issue,issue-work,council,commit,pr,code-review,design-implement}.md`.

When a rule is missing, contradictory, or silent on the exact question, surface the gap and ask the human. Do not guess.

---

## Quick start prompt

Copy-paste into any AI dev tool to onboard it:

```
You are the sequential AI dev for Quock, an unofficial React Native + Expo client for Ollama Cloud.

Rules:
1. Read AGENTS.md end-to-end before writing code.
2. Branch from `develop` by default, never from `main`. One feature → one branch → multi-commit → one PR into its declared base → STOP, wait for human merge. The maintainer may explicitly direct stacked work onto an unmerged integration branch.
3. Run /review (.agent/commands/code-review.md) before /pr — it is iterative and resets after every fix (except its declared severity-aware exit).
4. Add the assisting AI tool's `Co-Authored-By` trailer to commits it makes (and its attribution footer to PR bodies) — AI-authored work must stay traceable.
5. English in code, commits, PR bodies. Italian / other languages are fine in conversation only.
```

---

## The 5 non-negotiables

1. **Brand neutrality.** App, README, LICENSE, and About screen state that Quock is not affiliated with Ollama, Inc. The Ollama logo and mascot are never used inside Quock.
2. **MIT dual copyright preserved.** `LICENSE` keeps `Copyright (c) 2026 Matteo Celani` first and `Copyright (c) Ollama` second — never remove the Ollama line.
3. **Cloud backend, in-process on-device models only, except on the Mac.** On iOS and Android the backend is `ollama.com`, and the ban is on the HOST, not on a path: no localhost discovery, no paired-desktop mode, nothing that assumes an `ollama` daemon (the Mac's rule is below). Every `ollama.com` route is fair game — including `/api/tags`, which on that host is the cloud's own catalogue, not a local install list. The one local runtime that ships is the in-process engine in `modules/on-device-llm/` (MLX on Apple, llama.cpp on Android), which runs small models inside the app and checks and downloads them anonymously from `registry.ollama.ai` and the download host it redirects to. What Apple devices list comes from a file bundled in the app, never from Ollama's HTML at run time. The one other is Apple Intelligence (`modules/apple-intelligence/`): the iOS system model, local and offline, reached through Apple's own framework. If a feature requires any other runtime running outside the app, it does not ship.
   **On the Mac, and only there, the installed Ollama is the backend**: its public API on `http://127.0.0.1:11434` (or the address the person sets) serves local and cloud models, with its own account and its cloud switch. Without it, Quock uses its own signed connection to `ollama.com` or Apple Intelligence, never the in-process engine. The route of a request is fixed when it starts; cloud switched off in Ollama stays off in Quock, even when that Ollama stops or is removed, until an Ollama answers with cloud on or, while none answers, the person turns it on in Quock when asked; and two different accounts are never mixed silently. Quock never installs, starts on its own, updates or configures Ollama, never reads `~/.ollama`, and never uses its app's private server. No other machine on the network in v1.
4. **Ed25519 device keypair auth.** Every `ollama.com` API call is signed via `signRequest()` in `src/lib/crypto/sign.ts`; a call to the Mac's own Ollama is not signed, Ollama signs its cloud calls itself, and there the public model list is read with a throwaway key tied to no account. Seed lives in `expo-secure-store` only. No OAuth, password, cookie, JWT.
5. **The design system is owned in-repo.** No external design or UI libraries — every surface, primitive, and motion in Quock is built from `GlassOrb`, `Sheet`, `Button`, `Pressable`, the design tokens in `src/lib/design/`, and the Tailwind theme. Any new npm package requires explicit approval; justify it in the PR description.

---

## Tech stack (locked)

Expo SDK 58 (New Architecture, Fabric, TurboModules) · React 19 + React Native 0.88.1 · Expo Router · NativeWind v4 + Tailwind v3 · TanStack Query 5 · react-native-reanimated 4 + react-native-worklets · `@shopify/flash-list` · `expo-sqlite` · `expo-secure-store` · `react-native-mmkv` · `expo/fetch` (streaming) · `tweetnacl` (Ed25519) · `expo-blur` · `expo-linear-gradient` + `@react-native-masked-view/masked-view` (gradient blur masks behind the floating header / composer) · `zustand` 5 · `react-native-keyboard-controller` · `react-native-gesture-handler` v2.

**Banned (categorical)**: any third-party design / UI / component library (we own the design system) · Redux · Jotai · Recoil · axios · moment / dayjs (use `Intl.*`) · `@gorhom/bottom-sheet` (fails silently on iOS Fabric — we use our own `<Sheet>`) · native `<FlatList>` for messages · RN `Animated.*` legacy · `<TouchableOpacity>` (use `<Pressable>`).

---

## Getting started

| Command | Purpose |
| --- | --- |
| `pnpm install` | Install dependencies |
| `pnpm start` | Metro bundler |
| `pnpm ios` | Build + open iOS simulator |
| `pnpm android` | Build + open Android emulator |
| `pnpm prebuild` | Regenerate native `ios/` + `android/` projects |
| `pnpm typecheck` · `pnpm lint` · `pnpm test` | Build gate, with the guard scripts (see below) |

> **First run.** Needs **pnpm 11+** — Metro's hoist settings live in `pnpm-workspace.yaml` (not `.npmrc`, which pnpm 11 ignores).
> **On a physical device**, enable iOS **Developer Mode** (Settings → Privacy & Security) or Android **USB debugging** (Developer options) first, then `pnpm ios --device` / `pnpm android --device` — otherwise the app installs but won't launch.

**When the build breaks**, run in order: `pnpm start --reset-cache`, then `watchman watch-del-all && rm -rf ~/Library/Developer/Xcode/DerivedData/*`, then `cd ios && bundle exec pod install`. An Android build that dies on `Metaspace` needs a bigger `org.gradle.jvmargs` in `android/gradle.properties` (the template's 512m is not enough with the PDF modules) — that file is generated by prebuild, so the change does not survive in git.

---

## Repository structure

```
app/                      Expo Router routes (repo ROOT, not src/) — every file is a route, no components.
codegen/                  Generated Go type mirror (gotypes.gen.ts), imported as @/gotypes. Never hand-edit.
assets/                   Static app resources (app.json icons, splash, doc PDFs). In-app SVG icons live in src/assets/icons/.
modules/                  Local Expo native modules (Swift/Kotlin + expo-module.config.json). Autolinked at prebuild; adds no npm package.
src/
  modules/<feature>/      Feature business logic: hooks/, stores/, api/, lib/, context/, types.ts, constants.ts.
  components/             UI only, in levels: ui/ (atoms), patterns/ (components), layout/ (layouts), <feature>/ (screens). See ARCHITECTURE.md.
  lib/                    Infra shared by 2+ modules: api/, db/, design/, device/, contexts/, theme/, stores/, hooks/, constants/, types/, and plain helpers (markdown/, crypto/, geometry/, encoding/, …). lib/dev/ holds development-only helpers.
design/                   The design workspace: quock.fig, its HTML sources (v2/), generated tokens and build scripts. See DESIGN.md.
website/                  The marketing site: a separate static Next.js project with its own lockfile and rules (website/AGENTS.md).
```

Features today: `chat`, `auth`, `models`, `settings`.

**Placement rule.** Used by 2+ modules → `src/lib/` (or `components/ui/` for a primitive). Used by one module → inside that module. Used by one file → named constant at top of that file. When a module-local unit gets a second consumer, promote it in the same PR.

**Threshold rule.** 1 item → flat file (`hooks.ts`, `types.ts`). 2+ items → folder (`hooks/`, `types/`). No empty folders. No stub files "for the future" — the structure grows as features land, not in anticipation.

---

## Where to find what

| Topic | Canonical file |
| --- | --- |
| API client + Ed25519 signing | `src/lib/api/client.ts` · `src/lib/crypto/sign.ts` |
| API errors | `src/lib/api/errors.ts` |
| Streaming wire shape (chat) | `src/modules/chat/api/chat.ts` |
| Streaming pipeline (buffers, abort) | `src/modules/chat/lib/streamPipeline.ts` |
| Repository pattern | `src/lib/db/chatRepository.ts` · `messageRepository.ts` · `attachmentRepository.ts` |
| DB schema | `src/lib/db/schema.ts` |
| Branded ID types | `src/lib/types/ids.ts` |
| Design tokens (numeric) | `src/lib/design/tokens/` |
| Spring configs | `src/lib/design/motion.ts` |
| Color palette + semantic layer | `src/lib/design/colors.cjs` |
| Theme context | `src/lib/theme/ThemeContext.tsx` |
| Query keys factory | `src/lib/hooks/queryKeys.ts` |
| Zustand store pattern | Global: `src/lib/stores/toast.store.ts` (`create`). Per window: `src/lib/stores/overlay.store.ts` (`createStore`, made by `createWindowStores` in `windowStores.tsx`, read through `useWindowStores()`) |
| Persistent store (MMKV) | `src/lib/stores/settings.store.ts` |
| Sheet primitive (gesture, overlays slot) | `src/components/layout/Sheet.tsx` |
| GlassOrb / Button primitives | `src/components/ui/{GlassOrb,Button}.tsx` |
| Markdown parser (LLM-defensive) | `src/lib/markdown/parseMarkdown.ts` |
| Floating header pattern | `src/components/layout/FloatingHeader.tsx` |
| Native selectable reply text, context menus (iOS, `modules/native-text/`, JS wrappers in `src/lib/native/`; Android and Jest fall back to the React renderer and the old excerpt menu) | `src/components/chat/markdown/NativeMarkdown.tsx` · `src/components/chat/UserMessageMenu.tsx` |
| System Liquid Glass (iOS 26+, `modules/native-glass/`, JS wrapper in `src/lib/native/NativeGlass.ts`; Android, iOS before 26 and Jest keep the recipe) | `src/components/ui/SystemGlassOrb.tsx` |
| Toast wording | `src/lib/hooks/toastCatalog.ts`, system toasts in `systemToasts.ts`, a send's notices in `modules/chat/lib/sendNotices.ts` (copy follows `design/v2/65-toasts.html`) |
| Magic number registry (shared) | `src/lib/constants/magic-numbers.ts` |
| Design decisions, class → code map · one screen · editing the design file | `DESIGN.md` · `design/SCREENS.md` · `design/README.md` |

---

## How to add things

| Task | Pattern |
| --- | --- |
| New feature | `src/modules/<feature>/` (logic) + `src/components/<feature>/` (UI). Never scatter across the tree. |
| New server-state hook | `src/modules/<feature>/hooks/use<X>.ts`. Use `queryKeys.<x>(…)` from `@/lib/hooks/queryKeys`, never inline arrays. Components consume the hook — never call `useQuery` directly. |
| New repository method | Extend the relevant file in `src/lib/db/`. SQLite repos are native-module surfaces covered by Maestro E2E on device (see §Testing); their SQL may also run in Jest (see §Testing). Add a unit test for any pure helper extracted alongside. |
| New sheet | Compose `<Sheet>` + `<SheetHeader>`. Mount unconditionally as a sibling of whatever owns its trigger — the screen for a composer sheet, `ChatOverlays` for a header one (mounted by `app/_layout.tsx` on the chat routes and Settings, which own its triggers, and by the Settings route itself while it is presented over the chat); visibility is a prop, not a conditional render. |
| Dialog centered against the display, not the sheet | Pass it via the `overlays` slot of `<Sheet>` — otherwise an `absolute inset-0` dialog centers against the sheet body. |
| Labeled CTA (Cancel, Confirm, Sign Out, Upgrade, …) | `<Button>` with the matching variant. Never compose raw `<Pressable bg-X rounded-full>`. Sanctioned exceptions: `ConfirmDialog`'s internal `AlertAction` (the iOS 27 48pt alert tier sits between Button md/lg) a search bar's Cancel, a `Link` (the iOS bar text button, regular weight, no pill), and `ActionSheet`'s internal `Choice` (the full-width iOS action-sheet row). |
| Icon-only floating button | `<OrbButton>` from `@/components/patterns/OrbButton` (a 44pt `GlassOrb` holding one glyph; with `label`, a glass capsule). |
| New native capability | Only when the JS surface genuinely cannot reach it. A LOCAL Expo module in `modules/<name>/` — autolinked at prebuild, so it adds no npm package, and the generated root `ios/`/`android/` stay gitignored while the module's own native sources are committed. The JS wrapper is not part of it: the native side registers by name, so the wrapper follows the placement rule and lives with its consumer. Load it with `requireOptionalNativeModule` so the platforms you did not build for, and Jest, degrade to a no-op instead of throwing. No gate in this repo compiles native code — run a device build before calling it done. |
| New magic number | Module-local → `src/modules/<feature>/constants.ts`. Shared by 2+ modules → `src/lib/constants/magic-numbers.ts`. Never inline. |
| New design value (color, spacing, motion) | Extend one of the three design files (`colors.cjs`, `tailwind.config.js`, `tokens/`). Never inline at the use-site. |

---

## Code rules

### TypeScript

- No `any`. Use `unknown` + type guard if a type is truly unknown.
- Explicit return types on every exported function, hook, component.
- `interface` for object shapes (props, API payloads, entities); `type` for unions, intersections, branded, derived.
- Branded IDs from `src/lib/types/ids.ts` (`ChatId`, `MessageId`, `AttachmentId`) — never raw `number` / `string`. Brand via `asChatId()`, `asMessageId()`.
- `as const` for fixed configuration arrays and objects.
- Never mutate state, props, arrays, or objects in place — spread, `map`, `filter`.

### Imports & paths

- All imports use absolute `@/*` paths, including same-folder. Zero relative imports outside auto-generated code.
- No barrel `index.ts` files. Import directly from the source file. One exception: `src/lib/design/tokens/index.ts`, the compatibility entrypoint for `@/lib/design/tokens` (§Design system).
- Same rule for icons, which is where it costs the most: `import Menu from "lucide-react-native/icons/menu"` — a default import from the kebab-case file. The package root supplies `type LucideIcon` and nothing else, because Metro cannot tree-shake that barrel and one value import from it compiles all ~1780 icons into the bundle (measured: 1.37 MB, 28% of it). A lint rule blocks the barrel and lets the type through.
- Never invent or import packages not in `package.json`.
- Import order: external packages → `@/gotypes` → `@/*`. No blank lines between groups.

### Comments

- English only.
- 1-2 lines max per comment.
- Explain WHY, not WHAT.
- Prohibited: bullets, numbered lists, `-`/`*` list markers, decorative dividers (`// ── XYZ ──`), ASCII art, multi-paragraph blocks. Em-dash punctuation (`X — Y`) in prose is fine.
- Default to no comment unless the WHY is non-obvious.

### Naming

- Components `PascalCase`. Hooks `camelCase` starting with `use`. Utilities `camelCase`. Constants `UPPER_SNAKE_CASE`. Type aliases `PascalCase`.
- Booleans prefix `is`, `has`, `should`, or `can`.

### Styling (NativeWind v4)

- NativeWind classes for layout, color, spacing, typography. Inline `style={{}}` only for `useAnimatedStyle` results or measured numeric values.
- No arbitrary Tailwind values (`w-[50px]`, `text-[13px]`, `bg-[#xxx]`). Use the scale or extend `tailwind.config.js`.
- Semantic color classes (`bg-card`, `text-muted-foreground`) or `useThemeColors()` — never palette accessors (`gray2`), never inline hex.
- `clsx` for dynamic class merges — never template strings.
- **Tailwind-first scale.** Use stock Tailwind classes for fonts, spacing, tracking, radii. Never redefine a stock name with a different value, and never add a custom tier that's a synonym for a value a stock class already renders. NativeWind inlines `rem` at **14px** here (metro default, not overridden), so a stock class renders at 0.875× its web px — e.g. `text-xs` = 10.5px, `rounded-lg` = 7px. A custom px tier is allowed only where stock genuinely lacks a step a layout needs (e.g. `p-4.5` = 18px). `tokens/` holds only axes Tailwind can't express (icons, shadows, z-layers, motion, per-component layout) — one home per value, no synonyms.

### Components & React

- Named exports everywhere except Expo Router files (`app/_layout.tsx`, `app/index.tsx`, `app/[route].tsx`).
- `React.memo` wrapped: `export const X = React.memo(...)`. Never `export default React.memo(...)`.
- No `React.FC` / `React.FunctionComponent`. Type props directly.
- Hooks consuming React Context throw a clear error outside their Provider.
- Component file size: indicative ≤ 300 lines. Split only on a clean logical seam.

### Animations (Reanimated 4)

- Reanimated 4 worklets only. No RN `Animated.*` legacy.
- Spring configs from `src/lib/design/motion.ts` (`pressSpring`, `surfaceSpring`, `toggleSpring`, `sheetSpring`). Never hand-roll damping / stiffness.
- `useAnimatedStyle` results only on `Animated.*` components — never on `<View>` / `<Text>`.
- `useSharedValue` for JS-side values consumed by worklets — never closure capture.

### State

State is chosen by **persistence** and **scope**. Pick the bucket from the table — never duplicate the same piece of state across two buckets.

| Bucket | Tool | When |
| --- | --- | --- |
| Server state | TanStack Query, via `src/modules/<feature>/hooks/` | Anything originating from `ollama.com` or the Mac's Ollama (chats, messages, models, capabilities). Never `useQuery` / `useMutation` in components. Keys via `queryKeys.*` factory. |
| Volatile UI state | Zustand, one store per domain | Streaming chunks, sheet visibility, toast queue. App-wide in `src/lib/stores/` (the `shell` and `overlay` stores are made per window, ARCHITECTURE.md › UI state), feature in `src/modules/<feature>/stores/`. Never a mega-store. |
| Persistent prefs | Zustand + `persist` middleware (MMKV) | Theme, default model, haptics. `src/lib/stores/settings.store.ts`. Volatile stores never persist. |
| Persistent data | SQLite via repositories in `src/lib/db/` | Chat rows, message rows, attachments. No SQL outside repositories. |
| DI singletons | React Context (`ApiContext`, `DbContext`, `AuthContext`) | Wrap instances, not state. The exceptions are `ThemeContext` (the resolved theme), `DeviceProvider`'s per-window device model, `OverlayHost`'s per-window context (presented sheets, the window's toasts), and what a card or sheet tells the page inside it (its device model, its close, its bottom inset), see ARCHITECTURE.md. |
| Ephemeral | `useState` | Draft text, open / close, hover, focus. |

**State anti-patterns** (refuse on review):

- Duplicating server data in `useState` or Zustand — the cache is truth, refetch on mutation.
- Mirroring a TanStack Query cache into Zustand — use a TQ `select` or a custom hook.
- Global Context for ephemeral UI state — `useState` is the answer.
- Scattered `isLoading` / `isError` / `data` shadowing TanStack Query's own status fields.
- `useReducer` for simple toggles — `useState`.

### Zustand discipline

- Never `useXStore()` without a selector — whole-store subscriptions cause re-render storms.
- Object selectors require `useShallow` from `zustand/react/shallow`.
- Actions live inside the store. Never mutate via `set` from outside the store file.
- Never mirror a TanStack Query cache into Zustand. Use a TQ `select` or a custom hook instead.
- MMKV adapter only stores plain JSON-serializable values. Never persist React refs, functions, or SQLite rows.

### API & data access

- Components never call `fetch` directly. Go through `@/lib/api/client.ts` + `src/modules/<feature>/api/`.
- Use `expo/fetch` for streaming — global `fetch` has `response.body === null` on iOS.
- All API errors flow through `CloudAPIError` in `@/lib/api/errors`.
- Components never open SQLite directly — use a repository.
- Components never read SecureStore or MMKV directly — wrap in a hook (`useAuth`, `useSettingsStore`, …).

### Hook naming

Server-state hooks in `src/modules/<feature>/hooks/` follow a semantic prefix so a reader knows the lifecycle at a glance:

| Prefix | Meaning | Example |
| --- | --- | --- |
| `useGet*` | Single fetch | `useGetChat(id)` |
| `useList*` | List / paginated fetch | `useListChats()` |
| `useInfinite*` | Infinite scroll | `useInfiniteMessages(chatId)` |
| `useCreate*` | Create mutation | `useCreateChat()` |
| `useUpdate*` | Update mutation | `useUpdateChatTitle(id)` |
| `useDelete*` | Delete mutation | `useDeleteChat(id)` |
| `useSend*` | Streaming / fire-and-forget action | `useSendMessage(chatId)` |
| `usePrefetch*` | Hover / intent prefetch | `usePrefetchChat(id)` |

Non-server hooks (theme, haptics, keyboard state) keep plain `useX` names.

### Errors & logging

- Never swallow errors silently. `try { } catch (e) {}` is prohibited.
- Re-throw with cause preserved: `throw new Error("Action failed", { cause: error });`.
- Surface user-facing failures via a toast (`useToast`, wording from `toastCatalog`) OR the `status: 'error'` lifecycle on the message row.
- No `console.log`. Allowed: `console.error`, `console.warn`, `console.info`.
- Production catch blocks use `console.warn` (not `error`) so RN's dev LogBox does not fullscreen on expected mock failures.
- `__DEV__`-gated API trace logs (`[API] →`, `[API] ←`) carry the marker comment `// Debug trace log — remove before release.` so they can be greppable for v1.0.

### Magic numbers

- All durations, thresholds, throttle intervals, retry counts, status codes, byte sizes, animation timings → a `constants.ts`. Never inline.
- Module-local → `src/modules/<feature>/constants.ts`. Shared by 2+ modules → `src/lib/constants/magic-numbers.ts`.
- Not magic numbers: Tailwind utility values (`w-12`, `gap-2`), SVG attributes (`viewBox`, `cx`, `strokeWidth`, `d`), trivial 0 / 1 in boolean expressions, `padStart(2, "0")`.

### Sheets & modals

- `<Sheet>` from `@/components/layout/Sheet` is the only sheet primitive. Never `@gorhom/bottom-sheet`. A route that is a card on regular width (Settings) takes its frame from `<FormSheet>`, never a sheet of its own.
- `<SheetHeader>` for the header row (title + optional left/right slots, 36pt minimum height, `sheetPrimitive.headMinHeight`). All sheets consume it for visual unity, except an action sheet (`ActionSheetPresenter`), which draws its own cards.
- Sheets render unconditionally as siblings of whatever owns their trigger — visibility is a prop, never a conditional render. A sheet mounted where its trigger is not lets the trigger raise a store flag nobody renders, which then fires late on the next screen.
- `<Drawer>` (drawn by `AppShell`) is the second navigation primitive: the chats panel sliding in over the page under a scrim, or sitting beside it when the sidebar is tiled. A `<Sheet>` is a Modal in its own window and cannot share the page's gesture, so it can never do this.
- Dialogs centered against the display use the `overlays` slot of `<Sheet>`.

### Lists

- `@shopify/flash-list` with stable `keyExtractor`, `estimatedItemSize`, `getItemType` for mixed-row lists.
- Never `FlatList` for messages — performance degrades above ~50 rows.
- Auto-scroll only when the user is at the tail (see `isAtBottomRef` pattern in `MessageList.tsx`).

### Images

- `expo-image` only. Never RN `<Image>`.
- Attachment thumbs: prefer `uri` from `DbAttachment`; otherwise build a `data:` URI via `bytesToDataUri()` (memoized per chip).
- Static assets via `require("@/assets/images/...")`.

### Streaming chat

- Endpoint `/api/chat` on `ollama.com`, or on the Mac's own Ollama. Never `/api/v1/chat/:id` (that is the desktop app's proprietary endpoint).
- JSONL parsing via `parseJsonlFromResponse` from `@/modules/chat/api/jsonl`.
- Message lifecycle: `pending` → `streaming` → `complete` | `error` | `interrupted`. The `status` column is the source of truth. Never smuggle state inside `content`.
- Retry mutates the same row id — never delete + recreate. A landed reply is first parked in `message_versions` (the row always holds the version on screen, so history, copy and memory gating read it as before); a failed or empty one is reset in place. The pager swaps versions through `MessageRepository.selectVersion`. Retry on an older reply, and an edit of an older message, ask first (delete the later turns, or branch); a branch records `parent_chat_id`/`parent_message_id` and is titled `Branch – {title}`.
- **Thinking is opt-in; the `think` flag is omitted unless forced.** It rides as `think: true` only when the user has turned thinking on for the chat (a sticky per-chat toggle in the + hub) AND the model is thinking-capable; otherwise the flag is absent and the server applies the model's own default (thinking-capable models reason, others don't), so the user never has to manage it. `think: true` 400s on a non-thinking model, so the toggle is capability-gated. Detection being unreliable (`/api/show` sometimes omits `thinking` for a model that reasons, e.g. minimax-m3) is fine here: omitting lets such a model fall back to its own reasoning default rather than being suppressed.

### Markdown rendering (LLM-defensive)

The parser at `src/lib/markdown/parseMarkdown.ts` is intentionally permissive about malformed LLM output:

- Both `- ` and `* ` are valid bullet markers (CommonMark; LLMs emit either).
- Whitespace-only inline code spans are skipped (orphan backticks would otherwise render as empty chips).
- Paragraph source is sanitised before inline parsing: runs of 2+ backticks are stripped (LLM-emitted noise), whitespace is collapsed.
- CommonMark-style emphasis: the `*` / `**` marker must hug non-whitespace on both sides, otherwise the asterisks stay as literal text.
- LaTeX math: `$…$` / `\(…\)` inline, `$$…$$` / `\[…\]` display. Model prose is full of prices, so a `$` pair becomes math only when it hugs both delimiters, is not pure digits (`$5-$10`), and reaches across neither a code span nor a bracket it never opened; `\$` is a literal dollar. Display math owns its own block even when written inline with the prose, and an unterminated `$$` is bounded by the next blank line so a half-streamed equation costs one paragraph, not the whole reply.
- No typesetting engine (that would be a new dependency): `src/lib/markdown/mathText.ts` translates the commands models actually emit into Unicode, italicises single-letter variables the way every math renderer does, and leaves an unknown command visible as source rather than guessing a word.

### Testing

- Jest with `jest-expo`. React Native Testing Library for components. Maestro for E2E in `e2e/`.
- Tests co-located: `chat.ts` + `chat.test.ts`.
- Unit tests focus on logic that breaks silently in production: signing, wire shapes, streaming parsers, LLM-defensive markdown. Native-module surfaces (SQLite repositories, expo-image-picker) are covered by Maestro E2E on device; a repository's SQL may also be tested in Jest, on `src/lib/db/testSqlite.ts` (Node's in-memory SQLite) or a fake `runAsync`.
- Tests gated by native modules use `__mocks__/*.ts` shims. New native deps need a matching mock.
- No coverage thresholds — `pnpm test` passing is the gate. Avoid writing tests just to lift a percentage.

### Surgical edits

- Touch only the lines the task requires. Never rename what was not asked. Never reformat untouched code.
- Never use placeholders like `// ... existing code ...`. Always return complete functional code.
- English in code, comments, UI source strings, commit messages, and PR bodies. Italian / other languages stay in conversation and design notes — never in code.

---

## Design system

How the app looks, the settled visual decisions and how to build UI from the design file: [DESIGN.md](./DESIGN.md).

The design source lives in four files. Components consume from them — never invent at the use-site. The target look is **iOS 27** (values extracted from the Apple iOS/iPadOS 27 Figma kit).

**Who decides a visual question.** The maintainer, always. Agents propose options with a preference and never pick on their own (`/issue-work` CP-2). The options come from the app's existing surfaces (`/issue-work` L5); a design agent briefed with **Jony Ive's design philosophy** (restraint, reduction, iOS-native clarity) ranks them within this design system and states the preference. That brief is a lens, not an impersonation. The maintainer may answer CP-2 by delegating ("your call", "follow the designer"). A delegation is the maintainer's decision, not the agent's: the design agent's preferred option then applies and is reported back. Silence is never a delegation.

- `src/lib/design/colors.cjs` — Apple HIG palette + shadcn semantic layer (background, foreground, card, primary, secondary, muted, destructive, destructive-soft, border, ring) + iOS 27 semantics: translucent label ramp (`label`, `label-secondary`, `label-tertiary`), translucent separators (`separator`, `separator-opaque`), system fills (`fill-secondary`, `fill-tertiary`, `fill-quaternary`), `segmented-selected`, `toggle-on`, `scrim-sheet`, plus the redesign's `surface-raised` / `-card` / `-tile` (raised layers, elevated in Dark) and `signature` / `signature-ink` (Aqua Splash). The last five have their Tailwind class (`bg-surface-raised`, `bg-surface-raised-card`, `bg-surface-raised-tile`, `signature`, `signature-ink`) and their `ThemeContext` variable; the signature shows only as light.
- `tailwind.config.js` — named spacing and the iOS 27 type ramp (`text-large-title` … `text-caption-2`, plus `text-reply` on the 24pt reading leading; no letterSpacing, iOS tracks the system font, and `designTracking` is the design file's alone) — px-defined so each style renders at its exact pt (NativeWind rem is 14px; stock `text-*` tiers cannot express the ramp). Emphasized pairings at use-sites: `text-headline`/`text-body` and below take `font-semibold`; `text-title-2`, `text-title-1` and `text-large-title` take `font-bold` (Apple's Emphasized tiers).
- `src/lib/design/motion.ts` — springs and easing curves. Never call `Easing.bezier()` at a use-site.
- `src/lib/design/tokens/` — numeric tokens (icon size, stroke width, motion timings, component layout, opacity tiers, shadow profiles, `boxShadow.glass` recipes, sheet primitive geometry). `index.ts` is the compatibility entrypoint for `@/lib/design/tokens`; `colors.ts`, `foundation.ts`, `type.ts`, `layout.ts` (per-size-class values) and `components/` own their sectors. Split only on a clean sector seam, not at a fixed line count. Plain objects with inferred types, never a hand-written interface that repeats them; a value equal in meaning to a `foundation.ts` step (`radius.card`, `size.hitTargetMin`) or a `typeRamp` style references it; accessibility sizes override only what changes (`{ ...regular, … }`).

**Layering**: body = gray6, cards = white; secondary text = translucent `label-secondary` (via `muted-foreground`); hairlines = translucent `separator` (via `border`) — iOS grouped-list pattern, mandatory.

### Surface primitives

One surface primitive (`<GlassOrb>`) plus the labeled `<Button>`. **Liquid Glass is scoped, not global**: the glass (the system's own Liquid Glass on iOS 26+; below that, the recipe of BlurView + `boxShadow.glass` ring/inset speculars from tokens) lives ONLY on floating controls over scrollable content — orbs, floating toolbars. Controls inside opaque surfaces (sheet bodies, cards, alerts) use the solid system fills (`fill-secondary` / `fill-tertiary`). An earlier all-surfaces glass prototype was abandoned because glass over opaque sheet bodies degrades into fake 3D embossing — that constraint still stands; iOS 27 itself follows the same split. Android falls back to the solid orb recipe (dimezis blur + inset box-shadows misrender there).

- `<GlassOrb>` — pill-shape glass orb. On iOS 26+ it is the system Liquid Glass (`SystemGlassOrb`: refraction, light and the press response come from UIKit); below iOS 26 the blur recipe (theme-aware tint, glass ring + speculars, press feedback); on Android the solid orb. `GlassOrb` is the one place that picks the material: no shipped caller branches on platform or OS version, except `glassRestingStyle` (`ui/glassResting.ts`), which the launch outline paints before the theme exists. Used under the floating controls and surfaces: `OrbButton`, the header's capsule, toasts, menus and the + panel. Props: `variant: 'clear' | 'regular' | 'thick'`, `isInteractive`, `isDisabled`, `tintColor`, `borderRadius`. On the system glass `thick` is `regular` frosted with `systemThickTint` (toasts, which carry text); the recipe's tint table and `lift` are its alone: the material tints itself to what is under it.
- `<Button>` — labeled CTAs. Variants: `primary` (iOS Bordered-Prominent), `secondary` (iOS Bordered — `fill-secondary` surface), `plain` (Borderless accent label), `card` (the pill on a page's card surface, Sign Out). `tone="destructive"` turns the label red on `secondary`, `plain` and `card`. Sizes: `sm`/`md`/`lg` = 34/44/50 from `componentLayout.button` (`md` is a pushed page's nav-row Save); accessibility sizes grow the pill on their own. Booleans: `isDisabled`, `isLoading` (with `loadingLabel`), `isFullWidth`.

### Shape language

Apple HIG iOS 27 uses pill shape (`rounded-full`) across the system. Quock follows the same rule everywhere — labeled CTAs and icon orbs share one corner. The exceptions are the + panel's source tiles (`attachPanel.tileRadius`, 22pt, for the share-sheet aesthetic) and a `Button` whose label wraps at accessibility sizes (`button.ax.wrapRadius`, 28pt: a pill around several lines turns into a blob).

### Layout paradigm (Apple HIG iOS 27)

- **Header floats.** Three controls on a `pointerEvents="box-none"` container: the Chats orb, the model pill and one `More | New chat` capsule, which on a new chat is a profile orb opening Settings instead until the first message is sent (typing or attaching does not bring the capsule back; the same holds beside a tiled sidebar, whose profile row is also on screen). No monolithic bar. A `MaskedView` + `LinearGradient` mask paints a soft blur over the safe-area-top, fading to 0% at the control seam (the Scroll Edge Effect). Settings opens from the profile row at the foot of the Chats drawer, or from that header orb, as a stack of pushed pages (`app/settings/`, no native header; each page draws its own back orb and title with `SettingsPage`), not a sheet; on regular width that stack is a centred card (`FormSheet`) whose first page closes with Done. Beside the Duo's side bar the round controls stand in it, one above the other, and only the model pill stays on top. See `src/components/layout/FloatingHeader.tsx`.
- **Composer is one card.** A solid `bg-card` card holds the text on top and a button row below (Plus, the Search and Thinking pill toggles, send). A model that cannot use a tool does not show that toggle. The scroll-to-latest orb floats above the card.
- **The drawer slides over the page.** The Chats panel is three quarters of the screen, with a scrim over the page and 34pt trailing corners; the page does not move. The header and composer sit under it. On regular width it is a 320pt sidebar: beside the page with no scrim in a window wider than tall that leaves the page at least 390pt, over it otherwise; in the Duo's book pose it fills the leading half.
- **Sheets are floating cards (iOS 27).** Inset 6pt from the display sides and bottom (the card extends under the home indicator; content pads for it internally), corners 34pt top / 58pt bottom, glass shadow ring, 40×5 grabber — all from `sheetPrimitive` in tokens — over the `scrim-sheet` color (0.2 black, 0.48 in Dark so the raised sheet separates from the black page). The body is the raised page (`bg-surface-raised`) and the cards inside it are `bg-surface-raised-card`; the × sits on the leading edge. On regular width a sheet is a centred modal with one corner radius and no grabber.
- **Solid CTAs stay solid.** `<Button>` for labeled actions — never compose raw `<Pressable bg-X rounded-full>` (exceptions: `ConfirmDialog`'s internal `AlertAction`, a search bar's Cancel `Link` and `ActionSheet`'s `Choice`, see §How to add things).

---

## Platform notes (Fabric iOS 26)

Workarounds for known New-Architecture quirks. Apply categorically:

- **`<TextField>` single-line** — set `height: 44` via the `style` prop (not `className`); Fabric's intrinsic content size is unreliable for a fixed-height row. **Multi-line** — use `minHeight: oneLineHeight` + `maxHeight: maxLines * lineHeight` via `style` and let RN auto-grow inside; manual `onContentSizeChange` tracking jittered on Fabric iOS 26 and was abandoned.
- **`flex-1 aspect-square` in a `flex-row`** — collapses to height 0. Set explicit `width` and `height` instead.
- **`Modal` is a separate UIWindow.** Nest `<GestureHandlerRootView>` inside the `<Modal>`, not outside, or gestures will not register inside the modal.
- **Press tint vs scale** — when a `Pressable` overlay paints a tint and the inner view also scales, the edges of the scaled child diverge from the outer. When both are active, lock `scale = 1`.
- **`@gorhom/bottom-sheet`** — fails silently on Fabric. Use `<Sheet>`.
- **System glass under a fade** — UIKit's glass material, set while an ancestor sits at opacity 0, draws blank for good. `modules/native-glass` holds the material back until the view's first visible frame, so a layer that fades in (menus, toasts, the + panel) keeps fading as before; glass kept hidden for long is checked only a few times a second until it shows or unmounts. Never park glass under a see-through ancestor: a disabled `GlassOrb` dims what it holds, not the glass.

---

## Platform notes (Android)

- **`measureInWindow` carries the viewport offset** (minus the status bar; zero on iOS) — anchor against the overlay's own ancestor, both reads in one press (`anchorRelativeTo`); `measureLayout` also drops scroll offset.
- **Hardware back skips absolute overlays** — `<Modal>` catches it via `onRequestClose`; `ExcerptMenu` registers its own `BackHandler`.
- **Scrims go blur-free here**, so a tone tuned beside a blur has to be replaced — the excerpt dim takes `scrim`.

---

## Environment & secrets

Quock has no runtime `.env` — the device Ed25519 seed is generated on first launch and lives in `expo-secure-store`, never on disk in plain form. **Never paste tokens, API keys, or seed material in chat, commits, logs, or screenshots** — redact in summaries.

## Files not to edit

- `node_modules/`, `ios/Pods/`, `ios/build/`, `android/build/` — build artifacts. A dependency's own source changes only through `patches/`, never by editing the installed copy.
- `codegen/gotypes.gen.ts` (imported as `@/gotypes`) — regenerated from the Go backend; touching it manually breaks the next codegen run.
- `LICENSE` — touch is a STOP signal (see below).
- Compiled locale catalogs — edit the source, not the output.

## STOP signals (announce and wait for human)

- Need to add a new npm package.
- Need to add or edit a dependency patch in `patches/` (pnpm re-applies them on install; pin that version exactly).
- Need to change `app.json` identity (name, slug, scheme, bundleId).
- Need to break an existing public API surface (component prop, hook signature).
- Need to introduce a new top-level folder under `src/` (a new `src/modules/<feature>/` is fine; a new sibling of `@types`/`assets`/`components`/`lib`/`modules` is a STOP).
- Need to skip a `magic-numbers.ts` constraint (inline magic value).
- A migration adds a destructive DB operation (DROP COLUMN, DELETE FROM, …).
- Tests fail and the fix would require disabling a rule rather than fixing the cause.
- The change touches `LICENSE` text.
- `/review` has run 3 iterations and still finds violations the loop cannot auto-fix.
- AGENTS.md is silent, contradictory, or out-of-date on the exact question — surface the gap, do not guess.

## When the docs and the code disagree

The docs are the contract. If a rule in AGENTS.md no longer matches reality:

1. Stop. Do not silently follow the code over the docs (or vice versa) — both will drift.
2. Surface the gap to the human with a one-line summary of what conflicts.
3. If the rule needs to change, the **docs PR lands first** (small and isolated to the governing documentation). Then the code PR refers to the new rule.
4. Never develop against an obsolete rule. The cost of a one-day docs PR is lower than the cost of a feature built on a rule that turned out to be stale.

---

## Workflow

**One feature → one branch from its declared base → multi-commit → one PR into that base → STOP. The human merges before the next task unless they explicitly declare a stacked dependency.**

`develop` is the default base and integration branch. For work that depends on an unmerged integration branch, the maintainer may explicitly declare that branch as the branch point and PR base; the stacked PR still stops for a human merge. `main` is release-only — never push to `main` directly, never target `main` with a PR.

### Workflow principles

1. **Sequential, never parallel.** One feature at a time, one active branch and one active PR at a time. A maintainer-declared stack may leave base and dependent PRs open together, but its branches are still built and reviewed one at a time. Parallel work guarantees spaghetti and rule loss.
2. **Mandatory self-review.** `/review` runs before every PR and loops until clean (or until its severity-aware exit, defined in `code-review.md`).
3. **Stop at PR ready.** Once the PR is open, stop and wait for the human to merge. Only after merge do you move to the next task, unless the maintainer explicitly declares it as dependent work stacked on the unmerged base; each stacked PR still stops after opening.
4. **Trust the docs.** When in doubt, re-read AGENTS.md before inventing — existing rule beats improvisation.

### Branch naming

| Prefix | Use for | Example |
| --- | --- | --- |
| `feat/` | New feature or feature-shaping change | `feat/liquid-glass`, `feat/account-sheet` |
| `fix/` | Bug fix | `fix/sheet-grabber-velocity`, `fix/markdown-empty-chips` |
| `chore/` | Maintenance, deps, config, tooling | `chore/deps-reanimated-4-3`, `chore/agents-rewrite` |
| `docs/` | Docs-only change | `docs/onboarding` |
| `refactor/` | Refactor without new feature or fix | `refactor/sheet-primitive` |
| `release/X.Y.Z` | Release line cut from `develop` (or from `main` for a patch to the live version). Absorbs store review; fixes land here and are cherry-picked back to `develop`. | `release/0.1.2` |

Branch names are kebab-case, descriptive, no ticket numbers. GitHub issues are the tracker, but the number stays out of the branch name — the closing PR carries it as `Fixes #<n>`.

### Commit pattern

Incremental, never one mega-commit. Aim for 3-7 commits per task, each commit a logical step a reviewer can follow without re-reading the diff back-and-forth. One commit = one concern. When unrelated changes pile up locally, split before pushing.

### Anti-patterns

Cross-cutting workflow don'ts that apply to every command:

- Working on 2 features in parallel — sequential principle, one active branch and one active PR at a time.
- Mixing doc and code in the same PR — when a rule in AGENTS.md needs to change, the docs PR lands first, then the code PR refers to it.
- Inventing scope when in doubt — ask the human.

Command-specific anti-patterns (force-push, mega-commit, English-only, merge own PR, target main, …) live in the NEVER lists of each `.agent/commands/*.md` — those files are canonical for their procedure.

---

## Versioning & releases

Quock follows **SemVer** (`MAJOR.MINOR.PATCH`). A released version is a git **tag** (`vX.Y.Z`), not a branch — that keeps the flow linear. `develop` is the trunk where all work lands and never freezes; a `release/X.Y.Z` branch is cut from it to ship one version and absorbs the slow, async store review while `develop` keeps moving; `main` is only a marker of what is currently live, advanced on approval.

The full flow — branch model, when the version bump happens (first step of a release, on `develop`), cherry-picking review fixes back to `develop`, and the store-review cases — lives in [`.agent/commands/release.md`](.agent/commands/release.md). Read it when starting a release.

---

## Slash commands

Procedures live in `.agent/commands/`. `/commit`, `/pr` and `/review` are iterative loops: read AGENTS.md, check the diff, fix violations, restart — the cycle closes only when a clean pass produces zero violations; `/review` has one declared exception, its severity-aware exit for minor/nit findings from the third panel on, and `/pr` inherits it through its `/review` step. `/issue` and `/release-start` are linear, because neither produces a diff to re-verify. `/issue-work` is neither: it is a gated run that hands control back to the human at three points and cannot pass one of them on its own. `/council` is a bounded deliberation, at most three rounds (plus one Round 1 rerun if the human amends the brief) and a verdict, that advises a decision the human still makes.

| Command | Purpose | Rule file |
| --- | --- | --- |
| `/issue` | Classify + dedup + point at the code + `gh issue create` | `.agent/commands/issue.md` |
| `/issue-work <n>` | Analysis lenses + disqualifier test → 3 blocking human checkpoints → implement → `/pr` | `.agent/commands/issue-work.md` |
| `/council <question>` | Mobile expert council (iOS, Android, RN/Expo, CTO, design, privacy, product, QA) deliberates a decision → verdict with dissent, kill criteria, next step; advises, never decides | `.agent/commands/council.md` |
| `/commit` | Stage + diff + Conventional Commit + push | `.agent/commands/commit.md` |
| `/pr` | Run `/review` + rebase on the declared PR base + push + `gh pr create` | `.agent/commands/pr.md` |
| `/review` | Self-review + adversarial panel (independent critics + skeptic verify per finding) + auto-fix loop | `.agent/commands/code-review.md` |
| `/design-implement <area>` | Build one area of the design: SCREENS.md entries → existing components → Light/Dark simulator check → `// design:` markers → `/review` + `/pr` | `.agent/commands/design-implement.md` |
| `/release-start X.Y.Z` | Bump version on `develop`, cut `release/X.Y.Z`, build + submit; tag on approval | `.agent/commands/release.md` |
| `/cleanup` (post-merge) | Checkout the merged PR's base, pull, prune local branch | inline in `.agent/commands/pr.md` |

Conventional Commit `type`s and `scope`s are listed in `.agent/commands/commit.md` — that file is canonical, do not duplicate here. Each command's NEVER list (in its own `.md`) is the canonical reminder of procedure-specific rules; the AI-attribution policy (always co-author AI-made commits/PRs) lives in each command's write step.

## Build gate (zero tolerance)

```
pnpm typecheck                                 → 0 errors
pnpm lint                                      → 0 errors, 0 new warnings
pnpm test                                      → all passing
node scripts/check-imports.cjs                 → no import against ARCHITECTURE.md's levels (no ledger: any violation fails)
node scripts/check-ledger.cjs                  → no hand-written pattern count above its ledger
node design/scripts/check-tokens.cjs           → no unused design token
node design/scripts/export-tokens.cjs --check  → the generated W3C tokens match the app
node design/scripts/catalogue.cjs --check      → design/SCREENS.md is current and every `// design:` marker names a frame
```

`.github/workflows/ci.yml` runs all eight on every PR, a stacked one included; a stacked PR must still pass the same local gate before it opens. ARCHITECTURE.md › Guards says what each guard holds. PRs cannot merge on red CI.

---

## Model catalog

`src/modules/models/data/catalog.json` (plain-words lines, usage tier, Popular order, context, pulls) is generated, not edited: run `node scripts/build-model-catalog.mjs`, review the diff, commit. The lines the app shows live in `scripts/model-copy.json` (hand-written; a model without one falls back to ollama.com's first sentence). A new provider is a row in `data/providers.json`, a file in `src/assets/icons/providers/` and an import plus a `PROVIDER_LOGOS` entry in `src/components/models/providerLogos.ts`.

`src/modules/models/data/local-catalog.json` (what Ollama's library offers for download; Apple devices) is generated too: `node scripts/build-local-catalog.mjs`. Run it by hand only, never on a schedule: Ollama's terms ask for permission first. It holds facts; `ON_DEVICE_CATALOG_APPLE` alone decides what can be tapped.
