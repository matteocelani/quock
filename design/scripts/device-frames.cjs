// Device frames drawn from the iPhone ones: `<kit-frame from="20-conversation.html#Conversation · complete">` inside a
// device's <section> takes that iPhone screen's layers and puts each in its place there. devices.css holds every position.
const fs = require("node:fs");
const path = require("node:path");

const V2_DIR = path.join(path.resolve(module.path, "../.."), "design/v2");
const SECTION = /<section\b([^>]*)>([\s\S]*?)<\/section>/g;
// A store slide's screen is a <div>, so the catalogue, which reads sections, leaves marketing art out.
const STORE_SCREEN = /<div\b([^>]*\bclass="screen [^>]*)>(\s*<kit-frame\b[^>]*>[\s\S]*?<\/kit-frame>\s*)<\/div>/g;
const KIT_FRAME = /<kit-frame\b([^>]*)>([\s\S]*?)<\/kit-frame>/;
const ATTRIBUTE = /([\w-]+)="([^"]*)"/g;
const FRAME_TAG = /<kit-frame\b/g;
// What a `<kit-frame>` may carry besides `from`, and the values each takes.
const OPTIONS = {
  pose: ["book", "tabletop"],
  sidebar: ["hidden"],
  typing: ["true"],
};
const VOID_TAGS = new Set(["br", "hr", "img", "input", "kit-set"]);
// The drawer of the first is every device's sidebar, the keyboard of the second rises under `typing`, and the third is
// the chat behind a form sheet.
const SIDEBAR_SOURCE = "40-chats.html#Chats · open";
// The store's screens show the store's own chats (the third iPhone slide's drawer).
const STORE_FILE = "90-app-store.html";
const STORE_SIDEBAR_SOURCE = `${STORE_FILE}#iPhone 6.9 / 3`;
const TYPING_SOURCE = "10-home.html#Home · keyboard";
const BEHIND_SOURCE = "20-conversation.html#Conversation · complete";
// The default paint order of the kit's floating pieces (v2.css); an inline z-index wins.
const CLASS_Z = {
  "q-composer": 30,
  "q-drawer": 55,
  "q-header": 40,
  "q-nav": 40,
  "q-panel": 45,
  "q-scrim": 50,
  "q-sheet": 60,
  "q-menu": 70,
  "q-dialog-wrap": 80,
  "q-toast": 90,
  "q-keyboard": 20,
};
// Layers under this z belong to the page; the ones above cover it.
const SCRIM_Z = 50;
// A form sheet and its dim slide in between the page and whatever the iPhone page itself presents.
const FORM_Z = { dim: 50, form: 60, scrim: 62, sheet: 65 };
// The keyboard covers a tiled sidebar.
const KEYBOARD_Z = 56;
const RAIL_Z = 40;
// Beside the page the sidebar dims with it; laid over the page it stands on the scrim.
const SIDEBAR_Z = 45;
const DRAWER_Z = 55;
// Characters a drawer row shows before it is cut.
const TITLE_MAX = 28;
// A title that starts like the row the drawer already highlights is that same chat.
const SAME_CHAT_PREFIX = 20;

const DEVICES = {
  "screen-duo-outer": { size: "compact", hasRail: true, system: "duo-closed" },
  "screen-duo-inner-landscape": {
    size: "regular",
    hasRail: true,
    isTiled: true,
    system: "duo-open",
  },
  "screen-duo-inner": { size: "regular", system: "duo-portrait" },
  "screen-ipad-mini": { size: "regular", isPad: true },
  "screen-ipad-11-landscape": { size: "regular", isPad: true, isTiled: true },
  "screen-ipad-11": { size: "regular", isPad: true },
  "screen-ipad-13-landscape": { size: "regular", isPad: true, isTiled: true },
  "screen-ipad-13": { size: "regular", isPad: true },
};

const attr = (attrs, name) =>
  attrs.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`))?.[1];
const setAttr = (open, name, value) =>
  attr(open, name) === undefined
    ? open.replace(/(\/?>)$/, ` ${name}="${value}"$1`)
    : open.replace(
        new RegExp(`(\\s)${name}="[^"]*"`),
        (_, space) => `${space}${name}="${value}"`,
      );

// The direct children of a piece of markup, each split into its opening tag and what it holds.
function children(html) {
  const out = [];
  let depth = 0;
  let start = 0;
  let open = "";
  for (const m of html
    .replace(/<!--[\s\S]*?-->/g, (c) => " ".repeat(c.length))
    .matchAll(/<(\/?)([\w-]+)((?:"[^"]*"|[^>"])*)>/g)) {
    const isClose = m[1] === "/";
    const isVoid = VOID_TAGS.has(m[2]) || m[3].endsWith("/");
    if (!isClose && depth === 0) {
      start = m.index;
      open = m[0];
    }
    if (!isClose && !isVoid) depth += 1;
    if (isClose) depth -= 1;
    if (depth === 0) {
      const end = m.index + m[0].length;
      const inner = isVoid ? "" : html.slice(start + open.length, m.index);
      out.push(layer(open, inner, isVoid ? "" : m[0], html.slice(start, end)));
    }
  }
  if (depth !== 0)
    throw new Error(`Unbalanced markup near ${html.slice(0, 120)}`);
  return out;
}

function layer(open, inner, close) {
  return {
    open,
    inner,
    close,
    id: attr(open, "id") ?? "",
    classes: (attr(open, "class") ?? "").split(/\s+/),
    style: attr(open, "style") ?? "",
  };
}

const html = (l) => `${l.open}${l.inner}${l.close}`;
const has = (l, name) => l.classes.includes(name);
const restyle = (l, style) =>
  layer(
    setAttr(
      l.open,
      "style",
      [l.style.replace(/;\s*$/, ""), style].filter(Boolean).join("; "),
    ),
    l.inner,
    l.close,
  );
const zOf = (l) =>
  Number(
    l.style.match(/z-index:\s*(\d+)/)?.[1] ??
      l.classes.map((c) => CLASS_Z[c]).find((z) => z !== undefined) ??
      0,
  );

// A store slide's screen, by the slide's id.
function storeScreens(text) {
  const slides = children(text.match(/<body[^>]*>([\s\S]*)<\/body>/)[1]);
  const device = (slide) => children(slide.inner).find((l) => l.id === "Device");
  return new Map(
    slides
      .filter(device)
      .map((slide) => [slide.id, children(device(slide).inner)[0].inner]),
  );
}

const files = new Map();
function sectionsOf(file) {
  if (!files.has(file)) {
    const text = fs.readFileSync(path.join(V2_DIR, file), "utf8");
    files.set(
      file,
      file === STORE_FILE
        ? storeScreens(text)
        : new Map([...text.matchAll(SECTION)].map((m) => [attr(m[1], "id"), m[2]])),
    );
  }
  return files.get(file);
}

// The markup inside the iPhone frame a key names (`file#id`).
function sourceOf(key) {
  const [file, id] = [
    key.slice(0, key.indexOf("#")),
    key.slice(key.indexOf("#") + 1),
  ];
  const body = fs.existsSync(path.join(V2_DIR, file))
    ? sectionsOf(file).get(id)
    : undefined;
  if (body === undefined)
    throw new Error(`<kit-frame from="${key}">: no such frame`);
  return body;
}

// A section's `<kit-frame>`, or undefined when it is drawn by hand. A tag that would draw nothing, or not what it says, throws.
function readFrame(section) {
  const text = section.replace(/<!--[\s\S]*?-->/g, "");
  const count = (text.match(FRAME_TAG) ?? []).length;
  if (count === 0) return undefined;
  const at = text.slice(text.search(FRAME_TAG)).split("\n")[0];
  if (count > 1)
    throw new Error(`More than one <kit-frame> in a section: ${at}`);
  const m = text.match(KIT_FRAME);
  if (!m || m[1].endsWith("/"))
    throw new Error(`<kit-frame> needs its own closing tag: ${at}`);
  const options = Object.fromEntries(
    [...m[1].matchAll(ATTRIBUTE)].map(([, name, value]) => [name, value]),
  );
  const unread = m[1].replace(ATTRIBUTE, "").trim();
  if (unread) throw new Error(`<kit-frame> cannot read ${unread}: ${at}`);
  const { from, ...rest } = options;
  if (!from) throw new Error(`<kit-frame> without from: ${at}`);
  for (const [name, value] of Object.entries(rest))
    if (!OPTIONS[name]?.includes(value))
      throw new Error(`<kit-frame> does not know ${name}="${value}": ${at}`);
  return { ...options, sets: m[2], extra: text.replace(KIT_FRAME, "") };
}

// An iPhone screen's layers without the iPhone's own chrome; a full-size wrapper gives up its children.
function layersOf(key, device, expand) {
  // An iPad draws the on-device glyph as a tablet, as its copy says "this iPad".
  const source = device.isPad
    ? sourceOf(key).replace(/"smartphone"/g, '"tablet"')
    : sourceOf(key);
  // A message broken by hand for the iPhone's width flows at the device's own.
  const body = source
    .replace(/<br>/g, " ")
    .replace(/<kit-(status-bar|home-indicator)[^>]*>\s*<\/kit-\1>/g, "");
  return children(expand(body))
    .flatMap((l) =>
      /^position: absolute; inset: 0;?$/.test(l.style) && l.classes[0] === ""
        ? children(l.inner)
        : [l],
    )
    .filter((l) => !/^(Status bar|Home indicator)/.test(l.id))
    .map(flowTyped);
}

// The iPhone breaks typed text by hand, a span a line; elsewhere it wraps at the field's width, the caret after its last word.
const TYPED =
  /(?:<span class="text-body text-foreground">[^<]*<\/span>\s*)*<div class="flex-row items-center[^>]*>\s*<span class="text-body text-foreground">[^<]*<\/span>\s*<div id="Caret" style="([^"]*)"><\/div>\s*<\/div>/g;
// A field that scrolls keeps its lines: their number is what it shows.
const flowTyped = (l) =>
  l.inner.includes(", scrolls")
    ? l
    : layer(
        l.open,
        l.inner.replace(TYPED, (run, caret) => {
          const text = [...run.matchAll(/<span[^>]*>([^<]*)<\/span>/g)]
            .map((m) => m[1].trim())
            .join(" ");
          return `<span class="text-body text-foreground" id="Typed text"><span>${text}</span><span id="Caret" style="${caret}; display: inline-block; margin-left: 1px; vertical-align: bottom"></span></span>`;
        }),
        l.close,
      );

const isHeader = (l) => has(l, "q-header") || l.id.startsWith("Header");
const isWindowLayer = (l) =>
  has(l, "q-scrim") ||
  has(l, "q-keyboard") ||
  has(l, "q-dialog-wrap") ||
  (/inset: 0/.test(l.style) && /background/.test(l.style));

// Which box of devices.css places a layer; every other layer of the page sits on the reading column.
function boxOf(l, kind) {
  if (isWindowLayer(l)) return null;
  if (has(l, "q-drawer")) return null;
  if (l.id.startsWith("Action sheet")) return "actions";
  if (l.id === "Web sheet") return "web";
  if (kind.isSettings) {
    if (l.id.startsWith("Edit fact")) return "card";
    if (l.id.startsWith("Model sheet")) return "modal";
    if (has(l, "q-toast")) return kind.isForm ? "over" : "page";
    return "form";
  }
  if (isHeader(l) || l.id === "Top bar" || l.id === "More menu") return "bars";
  if (has(l, "q-hero") || l.id === "Signature aura") return "hero";
  if (has(l, "q-sheet"))
    return l.id.startsWith("Sources") ? "sources" : "modal";
  if (kind.hasSheet && zOf(l) > SCRIM_Z) return "modal";
  if (kind.hasDrawer && (l.id === "Lifted row" || has(l, "q-menu")))
    return "side";
  // While the drawer lies over the page its toast spans it, as on iPhone.
  if (kind.isOverlay && has(l, "q-toast")) return "side";
  if (kind.isLockScreen) return "lock";
  if (l.id.startsWith("Photo · ")) return "photo";
  if (kind.isOnboarding && !has(l, "q-toast")) return "onboarding";
  return "page";
}

const BOX_NAMES = {
  page: "Page",
  bars: "Bars",
  hero: "Hero area",
  modal: "Modal area",
  sources: "Sources area",
  form: "Settings form sheet",
  card: "Card area",
  over: "Over the form sheet",
  actions: "Actions area",
  side: "Sidebar area",
  web: "Web sheet area",
  lock: "Lock screen",
  photo: "Photo area",
  onboarding: "Onboarding column",
};

// The form sheet clips its pages, which keep the iPhone's own coordinates on a layer slid up under its shorter top.
const boxHtml = (box, z, content, isForm) =>
  box === "form"
    ? `<div class="kit-form${isForm ? " q-sheet" : ""}" id="${isForm ? BOX_NAMES[box] : "Settings page"}" style="z-index: ${z}"><div class="kit-form-page" id="Page">${content}</div></div>`
    : `<div class="kit-${box}" id="${BOX_NAMES[box]}" style="z-index: ${z}">${content}</div>`;

// Neighbours in the same box share one; the page under the scrim is one box whatever its layers' order.
function boxed(entries, isForm) {
  const out = [];
  for (const { box, z, l } of entries) {
    const last = out.at(-1);
    const twin =
      z < SCRIM_Z ? out.find((o) => o.box === box && o.z < SCRIM_Z) : last;
    if (box !== null && twin?.box === box) {
      twin.items.push(l);
      twin.z = Math.max(twin.z, z);
    } else out.push({ box, z, items: [l] });
  }
  return out
    .map(({ box, z, items }) =>
      box === null
        ? items.map(html).join("")
        : boxHtml(box, z, items.map(html).join(""), isForm),
    )
    .join("\n");
}

const unwrapSlot = (l) =>
  l === undefined
    ? []
    : has(l, "q-orb")
      ? [l]
      : children(l.inner).filter(
          (c) => c.inner !== "" || has(c, "q-orb") || c.style,
        );

// The Duo's side bar: navigation first, then the capsule standing on end, or the profile orb.
function sideBar(controls) {
  if (controls.length === 0) return "";
  return `<div class="kit-rail" id="Side bar · controls" style="z-index: ${RAIL_Z}">${controls.map(html).join("")}</div>`;
}

// Splits the header for its device: the leading orb goes when the sidebar is beside the page, and on the Duo's side bar
// only the pill, which carries text, stays horizontal.
function placeHeader(l, { device, isBeside }) {
  const [leading, pill, trailing] = children(l.inner);
  const lead = isBeside ? [] : unwrapSlot(leading);
  if (!device.hasRail) {
    const slot = isBeside ? layer(leading.open, "", leading.close) : leading;
    return {
      header: layer(l.open, [slot, pill, trailing].map(html).join(""), l.close),
      controls: [],
    };
  }
  const only = layer(l.open, html(pill), l.close);
  return {
    header: restyle(only, "justify-content: center"),
    controls: [...lead, ...unwrapSlot(trailing)],
  };
}

const DONE =
  '<div class="q-orb" id="Done" style="background: var(--q-accent); color: var(--q-on-accent)"><i data-lucide="check" data-size="22" data-stroke="2.4"></i></div>';

// A form sheet's root closes with Done on the trailing edge; its pushed pages keep Back. On the side bar Back leads it.
function placeNav(l, { device, isForm, expand }) {
  const [back, title, trailing] = children(l.inner);
  const balance = '<div id="Balance" style="width: 44px; height: 44px"></div>';
  if (isForm && title.inner === "Settings")
    return {
      nav: layer(l.open, `${balance}${html(title)}${expand(DONE)}`, l.close),
      controls: [],
    };
  if (isForm || !device.hasRail) return { nav: l, controls: [] };
  return {
    nav: layer(l.open, `${balance}${html(title)}${html(trailing)}`, l.close),
    controls: [back],
  };
}

const plain = (markup) =>
  markup
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();

// The app shortens the placeholder in a panel under 291 wide and at accessibility text sizes.
const shortenSearch = (l) =>
  layer(
    l.open,
    l.inner.replace("Search chats and messages", "Search chats"),
    l.close,
  );

// An unread row gives room to its dot, so in the closed Duo's narrower drawer its title is cut sooner.
const cutUnread = (l) =>
  layer(
    l.open,
    l.inner.replace(/(· unread"><span[^>]*>)([^<]*)…/g, (row, open, text) =>
      text.length < TITLE_MAX
        ? row
        : `${open}${text.slice(0, TITLE_MAX - 1).replace(/\s\S*$/, "")}…`,
    ),
    l.close,
  );

// The sidebar beside the page: the drawer's own rows, with the toggle in its header and no second New chat.
function placeDrawer(drawer, { device, isTiled, openChat, expand }) {
  const toggle = expand(
    '<div class="q-orb" id="Sidebar toggle"><i data-lucide="panel-left" data-size="22" data-stroke="2"></i></div>',
  );
  let inner = drawer.inner;
  const [header, ...rest] = children(inner);
  const rows = children(header.inner);
  const titleRow = rows.find((r) => r.inner.includes('id="New chat"'));
  const isToggleApart = device.isPad || titleRow === undefined;
  const title =
    titleRow && children(titleRow.inner).filter((c) => c.id !== "New chat");
  const head = rows.map((r) =>
    r === titleRow
      ? layer(
          r.open,
          [...(isToggleApart ? [] : [layer(toggle, "", "")]), ...title]
            .map(html)
            .join(""),
          r.close,
        )
      : r,
  );
  const bar = isToggleApart
    ? `<div class="flex-row items-center kit-sidebar-bar" id="Sidebar toolbar">${toggle}</div>`
    : "";
  inner = `${bar}${header.open}${head.map(html).join("")}${header.close}${rest.map(html).join("")}`;
  if (openChat === null)
    inner = inner.replace(
      / q-drawer-row-on("[^>]*>\s*<span class="[^"]*?) font-semibold/g,
      "$1",
    );
  else if (openChat !== undefined)
    inner = inner.replace(
      /(q-drawer-row-on" id=")[^"]*("[^>]*>\s*<span[^>]*>)[^<]*/,
      (row, a, b) =>
        row.includes(`Chat · ${openChat.slice(0, SAME_CHAT_PREFIX)}`)
          ? row
          : `${a}Chat · ${openChat.replace(/"/g, "")} · open${b}${openChat}`,
    );
  const named = setAttr(
    setAttr(
      drawer.open,
      "class",
      `q-drawer kit-sidebar${isTiled ? " kit-sidebar-tiled" : ""}`,
    ),
    "id",
    `Sidebar · ${isTiled ? "tiled" : "overlay"}`,
  );
  const open = setAttr(
    named,
    "style",
    `z-index: ${isTiled ? SIDEBAR_Z : DRAWER_Z}`,
  );
  return layer(open, inner, drawer.close);
}

// The first message names the chat, cut where a drawer row cuts it.
function chatTitle(layers) {
  const bubble = layers
    .map((l) => l.inner.match(/class="q-bubble"[^>]*>([\s\S]*?)<\/div>/)?.[1])
    .find(Boolean);
  if (bubble === undefined) return undefined;
  const text = plain(bubble);
  return text.length > TITLE_MAX
    ? `${text.slice(0, TITLE_MAX).trimEnd()}…`
    : text;
}

// Brings the keyboard up over a frame drawn without it: composer and thread take the places they have above one.
function typed(layers, device, expand) {
  const keyboard = layersOf(TYPING_SOURCE, device, expand).find((l) =>
    has(l, "q-keyboard"),
  );
  const raised = layers.map((l) => {
    if (has(l, "q-composer")) return restyle(l, "bottom: 344px");
    return has(l, "q-thread") ? restyle(l, "bottom: 480px") : l;
  });
  return [...raised, keyboard];
}

function applySets(layers, sets) {
  let out = layers;
  for (const m of sets.matchAll(/<kit-set\b([^>]*)>/g)) {
    const name = attr(m[1], "layer");
    const unread = m[1]
      .replace(/\s(?:layer|style)="[^"]*"/g, "")
      .replace(/\sdrop\b/, "")
      .trim();
    if (unread)
      throw new Error(`<kit-set layer="${name}"> cannot read ${unread}`);
    const target = out.find((l) => l.id === name);
    if (!target)
      throw new Error(
        `<kit-set layer="${name}">: no such layer (${out.map((l) => l.id).join(", ")})`,
      );
    const style = attr(m[1], "style");
    out = /\sdrop\b/.test(m[1].replace(/"[^"]*"/g, '""'))
      ? out.filter((l) => l !== target)
      : out.map((l) => (l === target ? restyle(l, style ?? "") : l));
  }
  return out;
}

function compose({ tag, sectionAttrs, frame, chrome, expand }) {
  const { from, pose, sidebar, typing, sets, extra } = frame;
  const deviceClass = (attr(sectionAttrs, "class") ?? "")
    .split(/\s+/)
    .find((c) => c in DEVICES);
  if (!deviceClass)
    throw new Error(`<kit-frame> outside a device frame: ${sectionAttrs}`);
  const device = DEVICES[deviceClass];
  const isRegular = device.size === "regular";
  let layers = applySets(layersOf(from, device, expand), sets);

  if (typing) layers = typed(layers, device, expand);
  const kind = {
    isSettings: layers.some((l) => has(l, "q-nav")),
    hasSheet: layers.some((l) => has(l, "q-sheet")),
    hasDrawer: layers.some((l) => has(l, "q-drawer")),
    isLockScreen: layers.some((l) => l.id === "Clock"),
    isOnboarding: !layers.some(
      (l) =>
        isHeader(l) || has(l, "q-nav") || l.id === "Notice" || l.id === "Black",
    ),
  };
  const isForm = kind.isSettings && isRegular;
  kind.isForm = isForm;
  // Consent fits whole on a tall display; on the short ones, and at accessibility sizes, it scrolls under its foot.
  const isAccessibilitySize = from.includes("AX3");
  const fitsWhole =
    !device.hasRail &&
    layers.some((l) => l.id === "Promises" || l.id === "Scroll") &&
    !isAccessibilitySize;
  if (isForm) {
    const behind = layersOf(BEHIND_SOURCE, device, expand).map((l) =>
      Object.assign(l, { isBehind: true }),
    );
    layers = [
      ...behind,
      layer(
        `<div class="q-scrim" id="Dim" style="z-index: ${FORM_Z.dim}">`,
        "",
        "</div>",
      ),
      ...layers,
    ];
  }
  // The sidebar stands beside the page where it fits, unless the person hid it or the page has no bars at all.
  const isTiled =
    sidebar !== "hidden" &&
    layers.some(isHeader) &&
    (device.isTiled || pose === "book");
  kind.isOverlay = kind.hasDrawer && !isTiled && isRegular;
  const isNewChat = !layers.some((l) => has(l, "q-thread"));
  const isStore = from.startsWith(`${STORE_FILE}#`);
  const openChat = isNewChat
    ? null
    : chatTitle(layers.filter((l) => has(l, "q-thread")));
  // The store's first chat already has its name in the store's drawer.
  const isNamed = isStore && openChat === chatTitle(layersOf(STORE_SIDEBAR_SOURCE, device, expand));

  const drawn = [];
  const controls = [];
  const put = (l, box, z = zOf(l)) => drawn.push({ l, box, z });
  // The launch outline keeps the sidebar's place empty: its chats are not read yet.
  const isLaunch = layers.some((l) => l.id === "Header · outline");
  if (isTiled && !kind.hasDrawer && !isLaunch) {
    const sidebarSource = isStore ? STORE_SIDEBAR_SOURCE : SIDEBAR_SOURCE;
    const drawer = layersOf(sidebarSource, device, expand).find((l) =>
      has(l, "q-drawer"),
    );
    put(
      placeDrawer(isAccessibilitySize ? shortenSearch(drawer) : drawer, {
        device,
        isTiled,
        openChat: isNamed ? undefined : openChat,
        expand,
      }),
      null,
      SIDEBAR_Z,
    );
  }
  for (const l of layers) {
    const box = boxOf(
      l,
      l.isBehind ? { ...kind, isSettings: false, hasSheet: false } : kind,
    );
    if (isHeader(l)) {
      const placed = placeHeader(l, { device, isBeside: isTiled });
      put(placed.header, "bars");
      controls.push(...placed.controls);
    } else if (has(l, "q-nav")) {
      const placed = placeNav(l, { device, isForm, expand });
      put(placed.nav, box, isForm ? FORM_Z.form : zOf(l));
      controls.push(...placed.controls);
    } else if (has(l, "q-drawer") && isRegular)
      put(
        placeDrawer(l, { device, isTiled, expand }),
        null,
        isTiled ? SIDEBAR_Z : DRAWER_Z,
      );
    else if (has(l, "q-drawer")) put(cutUnread(shortenSearch(l)), null);
    // A sidebar beside the page dims nothing.
    else if (kind.hasDrawer && isTiled && l.id === "Scrim") continue;
    else if (has(l, "q-keyboard"))
      put(chrome.keyboard(l, device), null, Math.max(zOf(l), KEYBOARD_Z));
    else if (isForm && !l.isBehind && box === "form" && zOf(l) < SCRIM_Z)
      put(l, box, FORM_Z.form);
    else if (
      isForm &&
      has(l, "q-scrim") &&
      l.id !== "Dim" &&
      zOf(l) === SCRIM_Z
    )
      put(restyle(l, `z-index: ${FORM_Z.scrim}`), null, FORM_Z.scrim);
    else if (isForm && has(l, "q-sheet")) put(l, box, FORM_Z.sheet);
    // A thread's place comes from devices.css: at its end when it overflows, else from the top.
    else if (has(l, "q-thread"))
      put(
        layer(
          l.open.replace(/;?\s*justify-content: flex-end/, ""),
          l.inner,
          l.close,
        ),
        box,
      );
    else put(l, box);
  }
  // A form sheet's own menu or lifted row floats over its scrim, outside the clipped card.
  const entries = drawn.map((e) =>
    e.box === "form" && e.z > FORM_Z.form ? { ...e, box: "over" } : e,
  );
  const body = boxed(
    entries.sort((a, b) => a.z - b.z),
    isForm,
  );

  const classes = [
    "kit-frame",
    `kit-${device.size}`,
    device.isPad && "kit-pad",
    device.hasRail && "kit-side-bar",
    pose && `kit-${pose}`,
    isTiled && "kit-tiled",
    layers.some((l) => has(l, "q-keyboard")) && "kit-typing",
    fitsWhole && "kit-fits",
  ].filter(Boolean);
  const sectionClass = `${attr(sectionAttrs, "class")} ${classes.join(" ")}`;
  const isBlack = layers.some((l) => l.id === "Black");
  const out = `${isBlack ? "" : chrome.system(device)}\n${body}\n${sideBar(controls)}\n${pose ? chrome.fold(pose) : ""}${expand(extra)}\n${chrome.homeIndicator(isBlack)}`;
  // Copy names the device in the hand.
  const local = device.isPad ? out.replace(/iPhone/g, "iPad") : out;
  return `${setAttr(`<${tag}${sectionAttrs}>`, "class", sectionClass)}${local}</${tag}>`;
}

// Every `<kit-frame>` of a file's body, composed. `expand` turns the kit's tags into markup, `chrome` draws the device.
function expandFrames(body, { expand, chrome }) {
  const draw = (tag) => (whole, sectionAttrs, inner) => {
    const frame = readFrame(inner);
    return frame ? compose({ tag, sectionAttrs, frame, chrome, expand }) : whole;
  };
  const out = body.replace(SECTION, draw("section")).replace(STORE_SCREEN, draw("div"));
  const left = out
    .replace(/<!--[\s\S]*?-->/g, "")
    .match(/<kit-frame\b[^\n]*/)?.[0];
  if (left) throw new Error(`<kit-frame> outside a section: ${left}`);
  return out;
}

module.exports = { children, expandFrames, readFrame, sourceOf };
