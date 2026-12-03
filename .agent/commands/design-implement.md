# /design-implement

**Triggers**: `/design-implement <area>`, `@design-implement <area>`, "implement the <area> screens", "build <area> from the design".

**Purpose**: turn one area of the design (`Home`, `Conversation`, `Model`, `Chats`, `Settings`, `Onboarding`, `Overlays`, `Toasts`, or a device page such as `iPad`) into code, frame by frame, with proof that each frame matches. One area per call, one PR per area.

**Pre-condition**: an iOS simulator is available, the working tree is clean, no other area is in flight (AGENTS.md §Workflow principles: sequential, never parallel), and you are on a new branch cut from an up-to-date `develop`, named `feat/design-<area>` (AGENTS.md §Branch naming).

## Step 0 — Read the rules (BLOCKING)

Read [`AGENTS.md`](../../AGENTS.md) end-to-end, then [`DESIGN.md`](../../DESIGN.md) end-to-end: the decisions, the devices, Done means, Code targets and Design classes → code.

## Step 1 — List the frames

```bash
node design/scripts/catalogue.cjs
grep -n "^### " design/SCREENS.md
```

Pick the area's frames from `design/SCREENS.md` (the iPhone ones first, then the device pages that redraw them). Read **only those entries**, never the whole catalogue and never a whole `design/v2/*.html` file: together they are megabytes. For a frame, read its `<section>` alone, found by its id:

```bash
grep -n 'id="Conversation · streaming"' design/v2/20-conversation.html
```

and read from that line to the next `<section`. To see it at 1:1, export that one frame (Light and Dark are two frames with the same name; the first is Light) into a scratch folder outside the repo:

```bash
openpencil find design/quock.fig --name "Conversation · streaming"
openpencil export design/quock.fig --node <id from find> -s 3 -o <scratch>/conversation-streaming-light.png
```

STOP and ask the maintainer when an entry says "No spec yet", when its spec and its frame disagree, or when its **Code target** says "no code yet" or names a board rather than a screen (`System`, `Components`: those are built through the screens that use them). Do not guess a screen.

## Step 2 — Map every class before writing code (BLOCKING on gaps)

For each frame, take its **Builds with** line and DESIGN.md › Design classes → code. Build only with those components; extend a component (a variant, a prop) rather than creating a parallel one.

If a frame uses a class family that has no row, or a row says "no code yet, ask": STOP. Propose one candidate component (an existing one found with `grep -rn` in `src/components/`, or a new one with its folder per AGENTS.md §Placement rule) and wait for the maintainer. A row the maintainer approves lands in DESIGN.md in the same PR.

## Step 3 — Build, one frame at a time

Work in the **Code target** of the entry. Tokens only (AGENTS.md §Styling, DESIGN.md › Done means); a missing value goes into its design file first. Keep each commit to one frame or one component change (AGENTS.md §Commit pattern).

## Step 4 — Compare with the frame (BLOCKING)

Run the app in the simulator at the frame's device size (iPhone 17/18 Pro for the iPhone page). For every frame:

1. Bring the app into the frame's exact state (data, scroll, keyboard, sheet).
2. Take a screenshot in **Light** and one in **Dark**.
3. Compare each with the frame at 1:1: layout, spacing, type, color, icons, copy. Fix and repeat until they match.
4. Check Dynamic Type at a large size and that every icon has a VoiceOver label.

Keep the screenshot pairs for the PR.

## Step 5 — Mark it built

Only after Step 4 passes, put the marker in the component or screen that draws the frame, as a comment:

```ts
// design: 20-conversation.html#Conversation · streaming
```

One marker per frame, on its own line, with the exact key from SCREENS.md. Then regenerate and check:

```bash
node design/scripts/catalogue.cjs && node design/scripts/catalogue.cjs --check
```

## Step 6 — Review and PR

Commit with `/commit` (.agent/commands/commit.md), then run `/pr` (.agent/commands/pr.md), which runs `/review` itself. The PR targets `develop` and carries its type label (`feature`) plus `needs-device`. The PR body lists every frame key it builds and attaches its Light and Dark screenshot pair. The maintainer marks frames verified after checking them; merging alone does not verify a screen.

## NEVER

- Work on two areas in one call, or open one PR for several areas.
- Read whole `design/v2/*.html` files or the whole SCREENS.md.
- Build a component that duplicates one in DESIGN.md › Design classes → code.
- Add a marker without its Light and Dark screenshots compared at 1:1.
- Edit `design/SCREENS.md` by hand, or change a frame to match the code (a frame changes only by the maintainer's decision, in `design/v2/`).
- Invent a state, a copy string or a value the frame doesn't show.
