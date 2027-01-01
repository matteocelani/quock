// The Mac window of a store slide: `<kit-window from="90-app-store.html#iPhone 6.9 / 1">` puts that iPhone screen's chat,
// chats list or model sheet in the window drawn in 10-window.mac.html, so a change to either shows here.
const fs = require("node:fs");
const path = require("node:path");
const { children, sourceOf } = require("./device-frames.cjs");

const WINDOW_FILE = "10-window.mac.html";
const CHAT = `${WINDOW_FILE}#Mac · Conversation · complete`;
const HOME = `${WINDOW_FILE}#Mac · Home · empty`;
const SHEET = `${WINDOW_FILE}#Mac · Model · sheet`;
const DESKTOP = "50-desktop.mac.html#Mac · Settings window";
const SIDEBAR_SOURCE = "90-app-store.html#iPhone 6.9 / 3";
const KIT_WINDOW = /<kit-window\s+from="([^"]*)"\s*>\s*<\/kit-window>/g;
// A regular-width iPad point in macOS points.
const SCALE = 0.77;

const html = (l) => `${l.open}${l.inner}${l.close}`;
const scaled = (n) => String(Math.max(1, Math.round(Number(n) * SCALE)));

// iPhone points become macOS points in what the iPhone's markup sets inline; the classes have their own Mac values.
const toMac = (markup) =>
  markup
    .replace(/data-size="(\d+)"/g, (_, n) => `data-size="${scaled(n)}"`)
    .replace(/style="([^"]*)"/g, (_, style) =>
      `style="${style.replace(/(\d+(?:\.\d+)?)px/g, (px, n) => (Number(n) > 1 ? `${scaled(n)}px` : px))}"`)
    .replace(/Built into iOS/g, "Built into macOS")
    .replace(/iPhone/g, "Mac");

const find = (layers, id, where) => {
  const found = layers.find((l) => l.id === id || l.id.startsWith(`${id} ·`));
  if (!found) throw new Error(`<kit-window>: no "${id}" in ${where}`);
  return found;
};
// Swaps what a named layer holds, wherever it sits in the markup.
function refill(markup, id, fill) {
  const layers = children(markup);
  const at = layers.findIndex((l) => l.id === id);
  if (at >= 0)
    return layers.map((l, i) => (i === at ? `${l.open}${fill(l.inner)}${l.close}` : html(l))).join("");
  return layers
    .map((l) => (l.inner.includes(`id="${id}"`) ? `${l.open}${refill(l.inner, id, fill)}${l.close}` : html(l)))
    .join("");
}

// `null` is a new chat, `undefined` the chat the drawer already has open.
function sidebar(layer, openTitle) {
  const drawer = children(sourceOf(SIDEBAR_SOURCE)).find((l) => l.id === "Drawer");
  let rows = "";
  refill(drawer.inner, "List", (inner) => (rows = toMac(inner)));
  // The open chat is the one on screen; a new chat has none.
  if (openTitle === null) rows = rows.replace(/ q-drawer-row-on"([^>]*>\s*<span class="[^"]*?) font-semibold/g, '"$1');
  else if (openTitle !== undefined) rows = rows.replace(/(q-drawer-row-on"[^>]*>\s*<span[^>]*>)[^<]*/, `$1${openTitle}`);
  rows = rows.replace(/<span class="flex-1 text-body/g, '<span style="white-space: nowrap; overflow: hidden" class="flex-1 text-body');
  return `${layer.open}${refill(layer.inner, "List", () => rows).replace("Free plan", "Pro plan")}${layer.close}`;
}

const TITLE_MAX = 28;
function titleOf(thread) {
  const text = thread.inner.match(/class="q-bubble"[^>]*>\s*<span[^>]*>([^<]*)/)[1];
  return text.length > TITLE_MAX ? `${text.slice(0, TITLE_MAX).trimEnd()}…` : text;
}

function openTitleOf(thread) {
  const drawerChat = children(sourceOf(SIDEBAR_SOURCE)).find((l) => l.id === "Open chat");
  const title = titleOf(thread);
  return titleOf(children(drawerChat.inner).find((l) => l.id === "Thread")) === title ? undefined : title;
}

// The model pill of the iPhone's header in the Mac's toolbar, and the iPhone's toggles in its composer.
function toolbar(layer, header) {
  const model = header.match(/model="([^"]*)"/)[1];
  const icon = header.includes('icon="smartphone"') ? "laptop" : "cloud";
  return html(layer)
    .replace(/<i data-(?:lucide="cloud"|asset="[^"]*")/, `<i data-lucide="${icon}"`)
    .replace(/(text-callout font-medium">)[^<]*/, `$1${model}`);
}
function composer(layer, source) {
  const has = (name) => new RegExp(`<kit-toggle name="${name}" state="on"`).test(source);
  const bar = (inner) => children(inner).filter((l) =>
    !(/^Search/.test(l.id) && !has("Search")) && !(/^Thinking/.test(l.id) && !has("Thinking"))).map(html).join("");
  const layers = children(layer.inner);
  return `${layer.open}${layers.map((l) => (l.classes.includes("q-composer-bar") ? `${l.open}${bar(l.inner)}${l.close}` : html(l))).join("")}${layer.close}`;
}

function compose(from) {
  const source = sourceOf(from);
  const wrapped = children(source);
  const open = wrapped.find((l) => l.id === "Open chat");
  const layers = open ? children(open.inner) : wrapped;
  const header = source.match(/<kit-header [^>]*>/)[0];
  const thread = layers.find((l) => l.id === "Thread");
  const sheet = layers.find((l) => l.id === "Model sheet");
  const base = children(sourceOf(thread ? CHAT : sheet ? SHEET : HOME)).filter((l) => !/^(Pointer|Help tag)/.test(l.id));
  return base
    .map((l) => {
      if (l.id === "Sidebar") return sidebar(l, thread ? openTitleOf(thread) : null);
      if (l.id === "Thread") return `${l.open}${toMac(thread.inner)}${l.close}`;
      if (l.id.startsWith("Toolbar · centre")) return toolbar(l, header);
      if (l.id === "Composer") return composer(l, source);
      if (l.id.startsWith("Model sheet")) {
        const own = children(l.inner);
        const head = find(own, "Sheet head", SHEET);
        const rest = children(sheet.inner).filter((c) => c.id !== "Sheet head" && !/grab/i.test(c.id));
        return `${l.open}${html(head)}${rest.map((c) => (c.id === "Bottom fade" ? html(c) : toMac(html(c)))).join("")}${l.close}`;
      }
      return html(l);
    })
    .join("\n");
}

// The desktop's menu bar, as tall as the notch.
const menuBar = () =>
  html(children(sourceOf(DESKTOP)).find((l) => l.id === "Menu bar")).replace('id="Menu bar"', 'id="Menu bar" style="height: 32px"');

// Every `<kit-window>` and `<kit-menu-bar>` of a file's body, with the window's own classes once.
function expandWindows(body) {
  if (!body.includes("<kit-window")) return body;
  const file = fs.readFileSync(path.join(path.resolve(module.path, "../.."), "design/v2", WINDOW_FILE), "utf8");
  const style = file.match(/<style>[\s\S]*?<\/style>/)[0];
  const out = body.replace(KIT_WINDOW, (_, from) => compose(from)).replace(/<kit-menu-bar><\/kit-menu-bar>/g, menuBar);
  const left = out.match(/<kit-(?:window|menu-bar)\b[^\n]*/)?.[0];
  if (left) throw new Error(`Not a tag mac-frames.cjs can read: ${left}`);
  return `${style}${out}`;
}

module.exports = { expandWindows };
