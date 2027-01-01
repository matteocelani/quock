// Builds design/quock.fig from design/v2/*.html, every layer bound to the token variables, Light and Dark canvases.
// `node design/scripts/build.cjs` rebuilds the file; `--only <a.html,…> --png <dir>` previews files as PNGs only.
const fs = require("node:fs");
const { Buffer } = require("node:buffer");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
// postcss is not a direct dependency: take the copy tailwindcss itself depends on, so no package is added.
const postcss = require(
  require.resolve("postcss", { paths: [require.resolve("tailwindcss")] }),
);
const tailwind = require("tailwindcss");
const { loadTokensModule } = require("./load-tokens.cjs");
const { expandFrames } = require("./device-frames.cjs");
const { joinFigs, loadOpenPencil } = require("./join-figs.cjs");
const { expandMac } = require("./mac-kit.cjs");

const ROOT = path.resolve(module.path, "../..");
const V2_DIR = path.join(ROOT, "design/v2");
const TOKENS_DIR = path.join(ROOT, "design/tokens");
const FIG_FILE = path.join(ROOT, "design/quock.fig");
const ICON_TYPES = path.join(
  ROOT,
  "node_modules/lucide-react-native/dist/types/icons",
);
const ASSET_ICONS = path.join(ROOT, "src/assets/icons");
const { designTracking, ...appTailwindConfig } = require(path.join(ROOT, "tailwind.config.js"));
// The frames set Inter, so the type ramp gets back the SF tracking the app leaves to iOS.
const tailwindConfig = {
  ...appTailwindConfig,
  theme: {
    ...appTailwindConfig.theme,
    extend: {
      ...appTailwindConfig.theme.extend,
      fontSize: Object.fromEntries(
        Object.entries(appTailwindConfig.theme.extend.fontSize).map(([name, [size, options]]) => [
          name,
          [size, { ...options, letterSpacing: designTracking[name] }],
        ]),
      ),
    },
  },
};

const IPHONE_PAGE = "iPhone";
// File suffix → page for device screens; the iPhone files have no suffix.
const SCREEN_PAGES = { duo: "iPhone Duo", ipad: "iPad", mac: "Mac" };
const COMPONENTS_PAGE = "Components";
// Empty frames at each device's size, waiting for their layouts once iPhone is signed off.
const DEVICES = {
  "iPhone Duo": [
    ["Duo closed (outer)", 466, 678],
    ["Duo open portrait (inner)", 669, 951],
    ["Duo open landscape (inner)", 951, 669],
  ],
  iPad: [
    ["iPad mini portrait", 744, 1133],
    ["iPad Pro 11 portrait", 834, 1210],
    ["iPad Pro 13 portrait", 1032, 1376],
    ["iPad Pro 13 landscape", 1376, 1032],
  ],
  Mac: [["Mac window", 1280, 800]],
};
// App Store screenshot rows in App Store Connect's pixels: label, width, height, how many.
const APP_STORE = [
  ["iPhone 6.9", 1320, 2868, 6],
  ["iPhone Duo", 2853, 2007, 6],
  ["iPhone Duo closed", 1398, 2034, 3],
  ["iPad 13", 2752, 2064, 6],
  ["Mac", 2880, 1800, 6],
];
const STORE_PAGE = "App Store";
const POSTERS_PAGE = "Posters";
// Inter widens its letters below 32px, down to 14px: em taken back so a line in a shrunken phone wraps as in the slide.
const INTER_OPTICAL = { max: 32, min: 14, em: 0.022 };
// Apple's bezels stay on this machine (.gitignore); without `--bezels` a device is a plain drawn frame, safe to commit.
const BEZELS_DIR = path.join(ROOT, "design/bezels");
// The devices of the store slides, by layer name. `width` and `bottom` place one on its slide, in the slide's px; `body` is
// the drawn frame: left, top, right and bottom inset in pt, then its corners.
const STORE_DEVICES = {
  Device: {
    width: 1040,
    bottom: 92,
    body: [[10, 7, 10, 7], [76, 76, 76, 76]],
    island: [182.5, 36, 125, 37],
    bezels: {
      light: "iphone-18-pro-max/iPhone 18 Pro Max - Black - Portrait.png",
      dark: "iphone-18-pro-max/iPhone 18 Pro Max - Silver - Portrait.png",
    },
  },
  "Device · Duo open": {
    width: 2100,
    bottom: 50,
    body: [[19, 17, 17, 19], [76, 76, 76, 76]],
    bezels: {
      light: "iphone-duo/iPhone Duo - Night Sky - Inner Open Landscape.png",
      dark: "iphone-duo/iPhone Duo - Star White - Inner Open Landscape.png",
    },
  },
  "Device · Duo closed": {
    width: 1056,
    bottom: 60,
    body: [[10, 11, 11, 11], [14, 72, 72, 14]],
    bezels: {
      light: "iphone-duo/iPhone Duo - Night Sky - Outer Closed Portrait.png",
      dark: "iphone-duo/iPhone Duo - Star White - Outer Closed Portrait.png",
    },
  },
  "Device · iPad": {
    width: 2070,
    bottom: 64,
    body: [[15, 12, 15, 14], [58, 58, 58, 58]],
    bezels: {
      light: 'ipad-pro-13/iPad Pro (M5) 13" - Space Black - Landscape.png',
      dark: 'ipad-pro-13/iPad Pro (M5) 13" - Silver - Landscape.png',
    },
  },
  "Device · MacBook": {
    width: 2270,
    bottom: 50,
    body: [[185, 118, 185, 76], [32, 32, 0, 0]],
    base: [14, 1184, 1902, 72],
    bezels: {
      light: "macbook-pro-14/MacBook Pro M5 14-inch Space Black.png",
      dark: "macbook-pro-14/MacBook Pro M5 14-inch Silver.png",
    },
  },
  // A Mac window stands on its own, large enough to read.
  "Device · window": { width: 2064, bottom: 76 },
};
// expo-blur intensity (0–100) to a background blur radius in pt; close to what the native blur draws.
const BLUR_PER_INTENSITY = 0.3;
// What macOS paints itself (toolbar glass, sidebar panel, menus): Light as v2/mac.css writes it, and its Dark twin.
const MAC_SYSTEM = {
  "#fafafa": "#1b1b1b", // panel
  "#fefefe": "#424242", // panel rim
  "#fdfdfd": "#1b1b1b", // tool
  "#fefeff": "#383838", // tool rim
  "#e4e4e4": "#3e3e3e", // tool, its menu open
  "#4d4d4d": "#e8e8e8", // tool ink
  "#bdbdbd": "#5c5c5c", // tool that cannot act
  "#f9f9f9": "#1f1f1f", // menu
  "#fffeff": "#4a4a4a", // menu rim
  "#262626": "#dedede", // menu ink
  "#b9b9b9": "#565656", // menu, keys and what cannot act
  "#e1e1e1": "#3e3e3e", // menu rule
  "#fafafc": "#1c1c1e", // Settings tab, chosen
  "#fefffe": "#3e3e41", // its rim
  "#6c6c6e": "#9a9a9c", // Settings tab ink
  "#006cf1": "#0783ff", // and in the system's accent
  "#464647": "#a2a2a4", // Settings title
  "#c9c9cb": "#49494b", // window control that cannot act
  "#dcdcdc": "#414141", // and behind an alert
  "#fffefe": "#363637", // popover
  "#eeeff0": "#191b1d", // alert
  "#fafbfb": "#323436", // alert rim
  "#dcdddd": "#2c2e31", // alert button
  "#f5c4c3": "#55282a", // alert button that erases
  "#aaaaaa": "#171717", // what an alert lays over the window
  "#d4e8ff": "#20466d", // selected text
  "#d4e8fe": "#284e76", // and in a field
};
const GLASS_BLUR = { clear: 40, regular: 70, thick: 95, toolbar: 70 };
// The OpenPencil CLI prints whole documents on stdout; Node's 1 MB default cuts them off.
const EXEC_MAX_BUFFER = 64 * 1024 * 1024;
// The whole file outgrows Node's default heap (4 GB) while its Dark canvases are built.
const HEAP_MB = 16384;
// How much HTML one import takes: the engine's capture must stay under the longest string Node can hold.
const PART_MAX_CHARS = 3_000_000;
// A PNG preview halves its scale until it fits the rasteriser, and gives up below this.
const MIN_PREVIEW_SCALE = 0.125;
const CHANNEL_MAX = 255;
// The CLI's eval result can run to thousands of lines; the summary needs only its head.
const RESULT_SUMMARY_LINES = 16;
// Board chrome around the frames (not app colors): canvas fills, titles and App Store slots.
const BOARD = {
  lightCanvas: { r: 0.91, g: 0.91, b: 0.93 },
  darkCanvas: { r: 0.24, g: 0.24, b: 0.26 },
  lightInk: { r: 0.11, g: 0.11, b: 0.12 },
  darkInk: { r: 1, g: 1, b: 1 },
  titleInk: "#1C1C1E",
  slot: { r: 0.95, g: 0.95, b: 0.97 },
  deviceEdge: { r: 0.32, g: 0.33, b: 0.35 },
  deviceBase: { r: 0.72, g: 0.73, b: 0.75 },
};

const args = process.argv.slice(2);
const argValue = (flag) =>
  args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined;
const only = argValue("--only")?.split(",");
const pngDir = argValue("--png");
const hasBezels = args.includes("--bezels");

function run(cmd, cmdArgs, options = {}) {
  return execFileSync(cmd, cmdArgs, {
    encoding: "utf8",
    maxBuffer: EXEC_MAX_BUFFER,
    env: { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --max-old-space-size=${HEAP_MB}` },
    ...options,
  });
}

// Every color variable, flattened to its slash name with its Light and Dark values.
function colorVariables() {
  const flatten = (group, prefix, out) => {
    for (const [key, node] of Object.entries(group)) {
      const name = prefix ? `${prefix}/${key}` : key;
      if (node.$type === "color") out[name] = node.$value;
      else flatten(node, name, out);
    }
    return out;
  };
  const read = (mode) =>
    flatten(
      JSON.parse(
        fs.readFileSync(
          path.join(TOKENS_DIR, `Color/${mode}.tokens.json`),
          "utf8",
        ),
      ),
      "",
      {},
    );
  return { light: read("Light"), dark: read("Dark") };
}

// Each variable gets a unique stand-in color so the layers that used it can be found and bound after import.
// The stand-in is the Light value nudged by a few units of blue, invisible if a binding were ever missed.
function sentinels(light) {
  const seen = new Map();
  const byVariable = {};
  for (const [name, value] of Object.entries(light)) {
    const [r, g, b] = value.components.map((c) => Math.round(c * CHANNEL_MAX));
    // Unique by RGB alone: SVG strokes lose their alpha on import, so RGB must still name the variable.
    const key = `${r},${g},${b}`;
    // Starting at 1 keeps every stand-in off the real value, so a literal color in a sketch never binds by accident.
    const nudge = seen.get(key) ?? 1;
    seen.set(key, nudge + 1);
    const blue = b >= 128 ? b - nudge : b + nudge;
    byVariable[name] = { r, g, b: blue, a: value.alpha };
  }
  return byVariable;
}

const cssVar = (name) => `--color-${name.replace(/\//g, "-")}`;

function iconSvg(name, size, stroke, rest) {
  const types = fs.readFileSync(path.join(ICON_TYPES, `${name}.d.ts`), "utf8");
  const preview = types.match(/data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)/);
  if (!preview) throw new Error(`No preview SVG for lucide icon "${name}"`);
  const inner = Buffer.from(preview[1], "base64")
    .toString("utf8")
    .match(/<svg[^>]*>([\s\S]*)<\/svg>/)[1];
  return (
    `<svg id="icon/${name}" data-icon="lucide:${name}" width="${size}" height="${size}" viewBox="0 0 24 24" ` +
    `fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round"${rest}>` +
    `${inner.trim()}</svg>`
  );
}

function assetSvg(name, size, rest) {
  // Provider logos live with the design (design/assets/providers); the app's own icons in src/assets/icons.
  const file = name.startsWith("providers/")
    ? path.join(ROOT, "design/assets", `${name}.svg`)
    : path.join(ASSET_ICONS, `${name}.svg`);
  const svg = fs.readFileSync(file, "utf8");
  return svg
    .replace(/<\?xml[^>]*>/, "")
    .replace(/<svg\b([^>]*)>/, (_, attrs) => {
      const kept = attrs.replace(/\s(width|height|id)="[^"]*"/g, "");
      return `<svg id="${name}"${kept} width="${size}" height="${size}"${rest}>`;
    });
}

const STATUS_BAR = `<div id="Status bar" style="position:absolute;top:0;left:0;right:0;height:54px;flex-direction:row;align-items:center;justify-content:space-between;padding:18px 32px 0 54px;z-index:60;color:var(--color-foreground)">
  <span style="font-size:17px;line-height:22px;font-weight:600;letter-spacing:-0.43px;color:var(--color-foreground)">9:41</span>
  <div style="flex-direction:row;align-items:center;gap:6px">
    <div style="color:var(--color-foreground)"><svg id="Cellular" width="19" height="12" viewBox="0 0 19 12"><rect x="0" y="8" width="3.4" height="4" rx="1" fill="currentColor"/><rect x="5" y="5.5" width="3.4" height="6.5" rx="1" fill="currentColor"/><rect x="10" y="3" width="3.4" height="9" rx="1" fill="currentColor"/><rect x="15" y="0" width="3.4" height="12" rx="1" fill="currentColor"/></svg></div>
    <div style="color:var(--color-foreground)"><svg id="Wi-Fi" width="17" height="12" viewBox="0 0 17 12"><path d="M8.5 2.6c2.3 0 4.4.9 6 2.4l1.2-1.2A10.2 10.2 0 0 0 8.5.9 10.2 10.2 0 0 0 1.3 3.8L2.5 5a8.5 8.5 0 0 1 6-2.4Zm0 3.4c1.4 0 2.6.5 3.6 1.4l1.2-1.2a6.7 6.7 0 0 0-9.6 0l1.2 1.2c1-.9 2.2-1.4 3.6-1.4Zm0 3.4c.5 0 1 .2 1.3.5L8.5 11.2 7.2 9.9c.3-.3.8-.5 1.3-.5Z" fill="currentColor"/></svg></div>
    <div style="color:var(--color-foreground)"><svg id="Battery" width="27" height="13" viewBox="0 0 27 13"><rect x="0.5" y="0.5" width="23" height="12" rx="3.8" fill="none" stroke="currentColor" stroke-opacity="0.35"/><rect x="2" y="2" width="20" height="9" rx="2.5" fill="currentColor"/><path d="M25 4.5v4c.8-.3 1.3-1.1 1.3-2s-.5-1.7-1.3-2Z" fill="currentColor" fill-opacity="0.4"/></svg></div>
  </div>
</div>`;
// iPad status bar: time and date on the leading side, 32pt tall (measured, iPadOS 27.2 simulator).
const STATUS_BAR_IPAD = `<div id="Status bar" style="position:absolute;top:0;left:0;right:0;height:32px;flex-direction:row;align-items:center;justify-content:space-between;padding:0 20px;z-index:60;color:var(--color-foreground)">
  <span style="font-size:12px;line-height:16px;font-weight:600;color:var(--color-foreground)">9:41  Tue 1 Dec</span>
  <div style="flex-direction:row;align-items:center;gap:6px;color:var(--color-foreground)"><svg id="Wi-Fi" width="15" height="11" viewBox="0 0 17 12"><path d="M8.5 2.6c2.3 0 4.4.9 6 2.4l1.2-1.2A10.2 10.2 0 0 0 8.5.9 10.2 10.2 0 0 0 1.3 3.8L2.5 5a8.5 8.5 0 0 1 6-2.4Zm0 3.4c1.4 0 2.6.5 3.6 1.4l1.2-1.2a6.7 6.7 0 0 0-9.6 0l1.2 1.2c1-.9 2.2-1.4 3.6-1.4Zm0 3.4c.5 0 1 .2 1.3.5L8.5 11.2 7.2 9.9c.3-.3.8-.5 1.3-.5Z" fill="currentColor"/></svg><span style="font-size:12px;line-height:16px;font-weight:600;color:var(--color-foreground)">100%</span><svg id="Battery" width="25" height="12" viewBox="0 0 27 13"><rect x="0.5" y="0.5" width="23" height="12" rx="3.8" fill="none" stroke="currentColor" stroke-opacity="0.35"/><rect x="2" y="2" width="20" height="9" rx="2.5" fill="currentColor"/><path d="M25 4.5v4c.8-.3 1.3-1.1 1.3-2s-.5-1.7-1.3-2Z" fill="currentColor" fill-opacity="0.4"/></svg></div>
</div>`;
// iPhone Pro Max: the time and the glyphs are centred beside its Dynamic Island.
const STATUS_BAR_MAX = STATUS_BAR.replace(
  "padding:18px 32px 0 54px",
  "padding:13px 40px 0 62px",
);
const HOME_INDICATOR = `<div id="Home indicator" style="position:absolute;bottom:8px;left:131px;width:140px;height:5px;border-radius:100px;background:var(--color-foreground);z-index:60"></div>`;
const HOME_INDICATOR_MAX = HOME_INDICATOR.replace("left:131px", "left:150px");

// The signature aura behind the bear: ten soft rings of `signature` (the importer drops radial gradients). The rings
// stack to about 25% at the centre. `top`/`left` place its 300pt box; centre it on the tile (tile top − 108). The Mac
// passes its own `size`, and the rings keep their proportions.
const AURA_SIZE = 300;
const AURA_RINGS = 10;
function aura(attrs) {
  const get = (key, fallback) =>
    Number(attrs.match(new RegExp(`${key}="([^"]*)"`))?.[1] ?? fallback);
  const box = get("size", AURA_SIZE);
  const scale = box / AURA_SIZE;
  const rings = Array.from({ length: AURA_RINGS }, (_, i) => {
    const size = box - i * 22 * scale;
    const inset = (box - size) / 2;
    return `<div style="position:absolute;left:${inset}px;top:${inset}px;width:${size}px;height:${size}px;border-radius:999px;background:var(--color-signature);opacity:0.028;box-shadow:0 0 ${40 * scale}px ${10 * scale}px var(--color-signature)"></div>`;
  }).join("");
  return `<div id="Signature aura" style="position:absolute;left:${get("left", 51)}px;top:${get("top", 192)}px;width:${box}px;height:${box}px">${rings}</div>`;
}

// The Duo's system area, measured on the iOS 27.2 simulator: 84 × 174 closed, 84 × 124 open landscape, 144 × 82 portrait.
// Its glyphs centre 48 from the trailing edge closed and 48.5 open landscape, not in the middle of the 84.
const [CELLULAR, WIFI, BATTERY] = [...STATUS_BAR.matchAll(/<svg id="(?:Cellular|Wi-Fi|Battery)"[\s\S]*?<\/svg>/g)].map((m) => m[0]);
const DUO_TIME = `<span style="font-size:17px;line-height:22px;font-weight:600;letter-spacing:-0.43px;color:var(--color-foreground)">9:41</span>`;
const DUO_RING =
  `<div class="items-center justify-center" id="Battery ring · Wi-Fi" style="width:34px;height:34px;border-radius:999px;border:3px solid var(--color-foreground);color:var(--color-foreground)">` +
  `${WIFI}</div>`;
const duoSystem = (style, content) =>
  `<div class="items-center" id="Status bar · system area" style="position:absolute;top:0;right:0;z-index:60;color:var(--color-foreground);${style}">${content}</div>`;
const SYSTEM_CHROME = {
  "duo-closed":
    duoSystem(
      "width:84px;height:174px;padding-top:82px;padding-right:12px;gap:7px",
      `${DUO_TIME}<div class="flex-row items-center" style="gap:4px;color:var(--color-foreground)">${CELLULAR}${WIFI}</div><div style="color:var(--color-foreground)">${BATTERY}</div>`,
    ) +
    `<div id="Camera · system" style="position:absolute;left:399.5px;top:29px;width:37px;height:37px;border-radius:999px;background:var(--color-shadow);z-index:60"></div>`,
  "duo-open": duoSystem("width:84px;height:124px;padding-top:36px;padding-right:13px;gap:12px", `${DUO_TIME}${DUO_RING}`),
  "duo-portrait": duoSystem(
    "width:144px;height:82px;flex-direction:row;justify-content:center;gap:12px",
    `${DUO_TIME}${DUO_RING}`,
  ),
};

// The fold while the Duo is half open: a soft shade over the 40pt band that holds nothing to tap.
const FOLD_SHADES = [0, 0.02, 0.04, 0.07, 0.1, 0.07, 0.04, 0.02, 0];
const fold = (pose) =>
  `<div class="kit-fold kit-fold-${pose}" id="Fold · reserved region">` +
  FOLD_SHADES.map((opacity) => `<div class="flex-1" style="background:var(--color-foreground);opacity:${opacity}"></div>`).join("") +
  `</div>`;

// The iPad's on-screen keyboard: five rows under the predictions bar. A number is a key's width in letter keys.
const IPAD_KEYS = [
  ["\`", "1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "-", "=", ["delete", 1.6]],
  [["tab", 1.6], "q", "w", "e", "r", "t", "y", "u", "i", "o", "p", "[", "]", "\\"],
  [["caps lock", 1.9], "a", "s", "d", "f", "g", "h", "j", "k", "l", ";", "'", ["return", 1.9]],
  [["shift", 2.5], "z", "x", "c", "v", "b", "n", "m", ",", ".", "/", ["shift", 2.5]],
  [["globe", 1.4], [".?123", 1.4], ["mic", 1.4], ["", 8.6], [".?123", 1.4], ["keyboard", 1.4]],
];
const IPAD_KEY_GLYPHS = new Set(["globe", "mic", "keyboard"]);
function ipadKeyboard(z, returnKey) {
  const glyphs = (names) => `<div class="flex-row" style="gap:22px">${names.map((name) => lucide(name, 20, 1.8)).join("")}</div>`;
  const key = (entry) => {
    const [label, grow] = Array.isArray(entry) ? entry : [entry, 1];
    const isFn = Array.isArray(entry) && label !== "";
    const isReturn = label === "return";
    const accent = isReturn && returnKey !== "return" ? ";background:var(--q-accent);color:var(--q-on-accent)" : "";
    const face = IPAD_KEY_GLYPHS.has(label) ? lucide(label, 22, 1.8) : `<span>${isReturn ? returnKey : label}</span>`;
    return `<div class="q-key${isFn ? " q-key-fn" : ""}" style="flex:${grow} 1 0;height:auto;min-width:0${accent}">${face}</div>`;
  };
  return (
    `<div class="q-keyboard kit-keyboard-pad" id="Keyboard · iPad" style="z-index:${z}">` +
    `<div class="flex-row items-center justify-between text-foreground" id="Shortcuts and predictions" style="height:44px;padding:0 18px">` +
    `${glyphs(["undo-2", "redo-2", "clipboard"])}${glyphs(["camera", "paperclip", "pen-line"])}</div>` +
    IPAD_KEYS.map((row) => `<div class="q-keyrow flex-1" style="gap:7px">${row.map(key).join("")}</div>`).join("") +
    `</div>`
  );
}

// What a device draws around an iPhone screen's layers (see device-frames.cjs).
const DEVICE_CHROME = {
  system: (device) => (device.isPad ? STATUS_BAR_IPAD : SYSTEM_CHROME[device.system]),
  homeIndicator: (isBlack) =>
    `<div id="Home indicator" class="kit-home-indicator" style="background:var(--color-${isBlack ? "primary-foreground" : "foreground"})"></div>`,
  fold,
  // The iPad has its own keys; the Duo keeps the iPhone's, widened in devices.css.
  keyboard: (layer, device) => {
    const z = Math.max(Number(layer.style.match(/z-index:\s*(\d+)/)?.[1] ?? 0), 56);
    if (!device.isPad) return { ...layer, open: layer.open.replace(/ style="[^"]*"/, "").replace(/>$/, ` style="z-index: ${z}">`) };
    const returnKey = layer.inner.match(/>(search|done|return)</)?.[1] ?? "return";
    return { ...layer, open: ipadKeyboard(z, returnKey), inner: "", close: "" };
  },
};

// Shared chrome, written once here so every screen stays identical (and Duo/iPad layouts can change it in one place).
const attr = (attrs, key) => attrs.match(new RegExp(`${key}="([^"]*)"`))?.[1];
const lucide = (name, size, stroke) =>
  `<i data-lucide="${name}" data-size="${size}" data-stroke="${stroke}"></i>`;

// <kit-header model="glm-5.3" icon="cloud" | asset="providers/zai" new-chat="dim" actions="profile" avatar="glyph" state="select" style="…"></kit-header>
// Chats orb · model pill · [More | New chat] capsule or profile orb (glyph: no name yet); the leading slot centres the pill.
function header(attrs) {
  const asset = attr(attrs, "asset");
  const isSelect = attr(attrs, "state") === "select";
  const icon = isSelect
    ? lucide("circle-dashed", 18, 2)
    : asset
      ? `<i data-asset="${asset}" data-size="16"></i>`
      : lucide(attr(attrs, "icon") ?? "cloud", 18, 2);
  const name = isSelect ? "Select model" : attr(attrs, "model");
  const isDimmed = attr(attrs, "new-chat") === "dim";
  const trailing =
    attr(attrs, "actions") === "profile"
      ? `<div class="q-header-slot" id="Trailing" style="justify-content: flex-end"><div class="q-orb" id="Profile · opens Settings">` +
        (attr(attrs, "avatar") === "glyph"
          ? `<span class="q-avatar" id="Avatar · no name" style="width: 36px; height: 36px; color: var(--q-label-2)">${lucide("user", 18, 2)}</span>`
          : `<span class="q-avatar" id="Avatar" style="width: 36px; height: 36px; font-size: 14px; line-height: 17px">AM</span>`) +
        `</div></div>`
      : `<div class="q-orb q-header-actions" id="More · New chat"><div class="q-header-action" id="More">${lucide("ellipsis", 22, 2)}</div>` +
        `<div class="q-header-divider" id="Divider"></div>` +
        `<div class="q-header-action${isDimmed ? " q-header-action-off" : ""}" id="New chat${isDimmed ? " · dimmed" : ""}">${lucide("square-pen", 20, 2)}</div></div>`;
  return (
    `<div class="q-header" id="Header"${attr(attrs, "style") ? ` style="${attr(attrs, "style")}"` : ""}>` +
    `<div class="q-header-slot" id="Leading"><div class="q-orb" id="Chats">${lucide("panel-left", 22, 2)}</div></div>` +
    `<div class="q-pill" id="Model"><div class="q-pill-icon">${icon}</div><span class="text-callout font-medium${isSelect ? " text-label-secondary" : ""}">${name}</span>` +
    `<div class="q-pill-chevron">${lucide("chevron-down", 18, 2)}</div></div>` +
    trailing +
    `</div>`
  );
}

// <kit-toggle name="Search" state="on|off"></kit-toggle> — the composer's Search / Thinking toggle pills.
function toggle(attrs) {
  const name = attr(attrs, "name") ?? "Search";
  const isOn = attr(attrs, "state") !== "off";
  const glyph = name === "Thinking" ? "brain" : "globe";
  if (!isOn)
    return (
      `<div class="q-pill-toggle" id="${name} · off" style="background: transparent; border: 1px solid var(--color-separator-opaque); color: var(--q-label-2); padding: 0 12px 0 9px; gap: 6px">` +
      `${lucide(glyph, 17, 2)}<span class="text-subhead font-semibold text-label-secondary">${name}</span></div>`
    );
  // The importer has no colour-mix, so the 12% accent wash is its own layer.
  return (
    `<div class="q-pill-toggle" id="${name} · on" style="background: transparent; padding: 0 12px 0 7px; gap: 6px">` +
    `<div class="items-center justify-center" id="${glyph === "brain" ? "Brain" : "Globe"} · filled" style="width: 20px; height: 20px; border-radius: 999px; background: var(--q-accent); color: var(--q-on-accent)">${lucide(glyph, glyph === "brain" ? 13 : 14, 2.2)}</div>` +
    `<span class="text-subhead font-semibold text-primary">${name}</span>` +
    `<div id="Accent tint" style="position: absolute; inset: 0; border-radius: 999px; background: var(--q-accent); opacity: 0.12"></div></div>`
  );
}

// Replaces the kit's placeholder tags with real markup: device chrome, Lucide icons and the app's own SVG icons.
function expand(html) {
  return expandMac(html)
    .replace(/<kit-aura\s*([^>]*)>\s*<\/kit-aura\s*>/g, (_, attrs) =>
      aura(attrs),
    )
    .replace(/<kit-header\s*([^>]*)>\s*<\/kit-header\s*>/g, (_, attrs) =>
      header(attrs),
    )
    .replace(/<kit-toggle\s*([^>]*)>\s*<\/kit-toggle\s*>/g, (_, attrs) =>
      toggle(attrs),
    )
    .replace(
      /<kit-status-bar\s+device="ipad"\s*><\/kit-status-bar>/g,
      STATUS_BAR_IPAD,
    )
    .replace(
      /<kit-status-bar\s+device="max"\s*><\/kit-status-bar>/g,
      STATUS_BAR_MAX,
    )
    .replace(
      /<kit-home-indicator\s+device="max"\s*><\/kit-home-indicator>/g,
      HOME_INDICATOR_MAX,
    )
    .replace(
      /<kit-status-bar\s*><\/kit-status-bar>|<kit-status-bar\s*\/>/g,
      STATUS_BAR,
    )
    .replace(
      /<kit-home-indicator\s*><\/kit-home-indicator>|<kit-home-indicator\s*\/>/g,
      HOME_INDICATOR,
    )
    .replace(/<i\s+([^>]*)>\s*<\/i>/g, (tag, attrs) => {
      const get = (key) =>
        attrs.match(new RegExp(`data-${key}="([^"]*)"`))?.[1];
      const rest = attrs.replace(
        /\sdata-(lucide|asset|size|stroke)="[^"]*"|^data-(lucide|asset|size|stroke)="[^"]*"/g,
        "",
      );
      const extra = rest.trim() ? ` ${rest.trim()}` : "";
      const size = get("size") ?? "20";
      if (get("lucide"))
        return iconSvg(get("lucide"), size, get("stroke") ?? "1.6", extra);
      if (get("asset")) return assetSvg(get("asset"), size, extra);
      return tag;
    });
}

function readSources() {
  const files = fs
    .readdirSync(V2_DIR)
    .filter((file) => file.endsWith(".html"))
    .filter((file) => !only || only.includes(file))
    .sort();
  if (files.length === 0) throw new Error("No screens to build");
  return files.map((file) => {
    const html = fs.readFileSync(path.join(V2_DIR, file), "utf8");
    const title =
      html.match(/<title>([^<]*)<\/title>/)?.[1] ??
      file.replace(/^\d+-|\.html$/g, "");
    const body = html.match(/<body[^>]*>([\s\S]*)<\/body>/)?.[1] ?? html;
    // 80–99: sheets, each on its own page named by its <title> (logos, studies).
    const kind = file.startsWith("00-components")
      ? "comp"
      : /^[89]\d-/.test(file)
        ? "sheet"
        : "screens";
    // Screens go to their device's page: `10-home.html` → iPhone, `10-home.ipad.html` → iPad (see SCREEN_PAGES).
    const device = file.match(/\.(\w+)\.html$/)?.[1];
    const page = SCREEN_PAGES[device] ?? IPHONE_PAGE;
    return { file, title, kind, page, body: expand(expandFrames(body, { expand, chrome: DEVICE_CHROME })) };
  });
}

async function compileCss(bundle, colors) {
  const { css } = await postcss([
    tailwind({
      ...tailwindConfig,
      content: [{ raw: bundle, extension: "html" }],
      corePlugins: { preflight: false },
    }),
  ]).process("@tailwind utilities;", { from: undefined });
  const vars = Object.entries(colors)
    .map(
      ([name, { r, g, b, a }]) =>
        `  ${cssVar(name)}: rgba(${r}, ${g}, ${b}, ${a});`,
    )
    .join("\n");
  const kit = ["kit.css", "v2.css", "devices.css", "mac.css"]
    .map((file) => fs.readFileSync(path.join(V2_DIR, file), "utf8"))
    .join("\n");
  // NativeWind inlines rem at 14px, so the root font size makes every stock class render at the app's size.
  return `html { font-size: 14px; }\nbody { margin: 0; }\n:root {\n${vars}\n}\n${kit}\n${css}`;
}

function bundleHtml(sources) {
  const group = ({ title, body, kind, page }) =>
    `<div ${kind === "sheet" ? `id="Sheet · ${title}" ` : kind === "screens" ? `id="Screens · ${page}" ` : ""}class="${kind}-group" style="flex-direction:column;gap:32px">` +
    `<span class="group-title" style="font-family:Inter,sans-serif;font-size:56px;line-height:64px;font-weight:700;color:${BOARD.titleInk}">${title}</span>` +
    `<div style="flex-direction:row;gap:80px;align-items:flex-start">${body}</div></div>`;
  const rows = sources.map(group).join("\n");
  return `<!doctype html><html><head><meta charset="utf-8"></head><body><div id="Board" style="flex-direction:column;gap:240px;padding:0">${rows}</div></body></html>`;
}

// A bundle too large for one import, split between files.
function importParts(sources) {
  const parts = [];
  let size = Infinity;
  for (const source of sources) {
    if (size + source.body.length > PART_MAX_CHARS) {
      parts.push([]);
      size = 0;
    }
    parts.at(-1).push(source);
    size += source.body.length;
  }
  return parts;
}

// Runs inside OpenPencil (Figma Plugin API): sorts the import into pages, binds the stand-in colors to the token
// variables, adds glass blur, and builds the iPhone page's Light and Dark canvases. Receives its data as JSON.
function postProcessCode(data) {
  return `
const DATA = ${JSON.stringify(data)};
await figma.loadFontAsync({ family: "Inter", style: "Regular" });
await figma.loadFontAsync({ family: "Inter", style: "Semi Bold" });
await figma.loadFontAsync({ family: "Inter", style: "Bold" });
const vars = figma.variables.getLocalVariables();
const colorCol = figma.variables.getLocalVariableCollections().find((c) => c.name === "Color");
const byName = Object.fromEntries(vars.map((v) => [v.name, v]));
const lightMode = colorCol.modes.find((m) => m.name === "Light").modeId;
const darkMode = colorCol.modes.find((m) => m.name === "Dark").modeId;
const key = (c, a) => [Math.round(c.r * DATA.channelMax), Math.round(c.g * DATA.channelMax), Math.round(c.b * DATA.channelMax), Math.round((a ?? 1) * 100)].join(",");
const lookup = new Map(Object.entries(DATA.sentinels).map(([name, s]) => [[s.r, s.g, s.b, Math.round(s.a * 100)].join(","), name]));
const lookupRgb = new Map(Object.entries(DATA.sentinels).map(([name, s]) => [[s.r, s.g, s.b].join(","), name]));
const nameFor = (p) => lookup.get(key(p.color, p.opacity)) ?? lookupRgb.get(key(p.color, 1).split(",").slice(0, 3).join(","));
const pageNamed = (name) => {
  const p = figma.createPage();
  p.name = name;
  return p;
};

const importPage = figma.root.children[0];
importPage.name = DATA.iphonePage;
const board = importPage.findOne((n) => n.name === "Board");
// x/y are relative to the parent here, so the page position is the sum up the ancestor chain.
const pagePosition = (node) => {
  let x = 0, y = 0;
  for (let n = node; n && n.type !== "PAGE"; n = n.parent) { x += n.x; y += n.y; }
  return [x, y];
};
const inGroup = (group) => (n) => n.type === "FRAME" && n.parent && n.parent.type === "FRAME" && n.parent.parent && n.parent.parent.name === group;
const titleOf = (group) => (n) => n.name === "group-title" && n.parent && n.parent.name === group;

// Components: lifted onto their own page as they sat in the bundle.
const componentsPage = pageNamed(DATA.componentsPage);
const compNodes = board ? [...board.findAll(titleOf("comp-group")), ...board.findAll(inGroup("comp-group"))] : [];
const compTop = compNodes.length ? Math.min(...compNodes.map((n) => pagePosition(n)[1])) : 0;
for (const [node, [x, y]] of compNodes.map((n) => [n, pagePosition(n)])) {
  componentsPage.appendChild(node);
  node.x = x;
  node.y = y - compTop;
}

// Sheets (80–99-*.html): one page each, named by the file's <title>, laid out as drawn.
const sheetPages = [];
for (const group of board ? board.findAll((n) => n.name.startsWith("Sheet · ")) : []) {
  const page = pageNamed(group.name.slice("Sheet · ".length));
  const nodes = [...group.findAll((n) => n.name === "group-title" && n.parent === group), ...group.findAll((n) => n.type === "FRAME" && n.parent && n.parent.parent === group)];
  const top = nodes.length ? Math.min(...nodes.map((n) => pagePosition(n)[1])) : 0;
  for (const [node, [x, y]] of nodes.map((n) => [n, pagePosition(n)])) {
    page.appendChild(node);
    node.x = x;
    node.y = y - top;
  }
  sheetPages.push(page);
}

// Screens: each device page gets one large Light canvas keeping the files' rows; its Dark canvas is built below.
const PAD = 160;
const HEADER = 260;
const screenPageNames = [...new Set((board ? board.children : []).filter((g) => g.name.startsWith("Screens · ")).map((g) => g.name.slice("Screens · ".length)))];
const canvases = [];
for (const pageName of screenPageNames) {
  const page = pageName === DATA.iphonePage ? importPage : pageNamed(pageName);
  const groups = board.children.filter((g) => g.name === "Screens · " + pageName);
  const light = figma.createFrame();
  light.name = "Light";
  page.appendChild(light);
  // Each file's row is stacked under the previous one on this page (other devices' rows sat between them in the bundle).
  const placed = [];
  let cursor = PAD + HEADER;
  for (const g of groups) {
    const nodes = [...g.findAll((n) => n.name === "group-title" && n.parent === g), ...g.findAll((n) => n.type === "FRAME" && n.parent && n.parent.parent === g)];
    const pos = nodes.map((n) => [n, pagePosition(n)]);
    if (!pos.length) continue;
    const gx = Math.min(...pos.map(([, [x]]) => x));
    const gy = Math.min(...pos.map(([, [, y]]) => y));
    const bottom = Math.max(...pos.map(([n, [, y]]) => y - gy + n.height));
    for (const [node, [x, y]] of pos) {
      light.appendChild(node);
      node.x = x - gx + PAD;
      node.y = y - gy + cursor;
      placed.push(node);
    }
    cursor += bottom + 240;
  }
  const contentW = Math.max(1200, ...placed.map((n) => n.x + n.width - PAD));
  light.resize(contentW + PAD * 2, Math.max(cursor - 240 + PAD, 600));
  light.x = 0;
  light.y = 0;
  light.clipsContent = false;
  canvases.push({ page, pageName, light });
}
if (board) board.remove();

let bound = 0;
const warnings = [];
const rebind = (paints) =>
  paints.map((p) => {
    if (p.type !== "SOLID") return p;
    const name = nameFor(p);
    if (!name || !byName[name]) return p;
    bound += 1;
    return figma.variables.setBoundVariableForPaint({ ...p, opacity: 1 }, "color", byName[name]);
  });
const blurFor = { "component/glass-orb/tint/clear": "clear", "component/glass-orb/tint/regular": "regular", "component/glass-orb/tint/thick": "thick", "component/glass-toolbar/tint": "toolbar" };
for (const node of [...canvases.flatMap((c) => c.light.findAll(() => true)), ...componentsPage.findAll(() => true), ...sheetPages.flatMap((p) => p.findAll(() => true))]) {
  if ("fills" in node && Array.isArray(node.fills)) {
    const before = node.fills.map((p) => (p.type === "SOLID" ? nameFor(p) : null));
    node.fills = rebind(node.fills);
    const glass = before.map((n) => blurFor[n]).find(Boolean);
    if (glass) node.effects = [...node.effects, { type: "BACKGROUND_BLUR", radius: DATA.glassBlur[glass], visible: true }];
  }
  if ("strokes" in node && Array.isArray(node.strokes) && node.strokes.length) node.strokes = rebind(node.strokes);
  // A text with several colors keeps them per character range, which the node-level fills above don't reach.
  if (node.type === "TEXT" && node.fills === figma.mixed) {
    for (const seg of node.getStyledTextSegments(["fills", "fontName"])) {
      try {
        await figma.loadFontAsync(seg.fontName);
        node.setRangeFills(seg.start, seg.end, rebind(seg.fills));
      } catch (error) {
        warnings.push(node.name + ": " + error.message);
      }
    }
  }
}

// The importer drops CSS gradients, so the scroll-edge fades are painted here from the theme's background.
// Each edge as [position, opacity] stops. The Mac's toolbar hides what is behind its controls, then lets it through in two steps.
const EDGES = { "Top edge": [[0, 1], [1, 0]], "Bottom edge": [[0, 0], [1, 1]], "Toolbar edge": [[0, 1], [0.57, 1], [0.63, 0.55], [0.86, 0.3], [1, 0]] };
const edgeFill = (stops, bg) => ({
  type: "GRADIENT_LINEAR",
  gradientTransform: [[0, 1, 0], [-1, 0, 1]],
  gradientStops: stops.map(([position, a]) => ({ position, color: { ...bg, a } })),
});
// An edge inside a raised layer (sheet, drawer) fades into that layer's colour, not the page's.
const isInsideRaised = (n, root) => {
  for (let p = n.parent; p && p !== root.parent; p = p.parent) if (/sheet|drawer/i.test(p.name)) return true;
  return false;
};
const paintEdges = (root, bg, mode = bg === DATA.background.dark ? "dark" : "light") => {
  for (const n of root.findAll((n) => n.name in EDGES)) n.fills = [edgeFill(EDGES[n.name], isInsideRaised(n, root) ? DATA.raised[mode] : bg)];
};

// The token import orders modes by name (Dark first), so every top frame pins its mode explicitly.
const canvasHeader = (canvas, label, ink) => {
  const t = figma.createText();
  t.fontName = { family: "Inter", style: "Bold" };
  t.characters = label;
  t.fontSize = 120;
  t.fills = [{ type: "SOLID", color: ink }];
  canvas.appendChild(t);
  t.x = PAD;
  t.y = PAD - 40;
};
for (const node of componentsPage.children) if (node.type === "FRAME") node.setExplicitVariableModeForCollection(colorCol, lightMode);

// Dark canvas: the same screens with the Dark mode, dark shadow recipes and dark edge fades.
// The Mac's own paints (MAC_SYSTEM) have no variable, so they change with the canvas by value.
const hexOf = (c) => "#" + [c.r, c.g, c.b].map((v) => Math.round(v * DATA.channelMax).toString(16).padStart(2, "0")).join("");
const swapSystem = (paints) =>
  paints.map((p) => {
    const dark = p.type === "SOLID" && !p.boundVariables?.color ? DATA.macSystem[hexOf(p.color)] : undefined;
    return dark ? { ...p, color: dark } : p;
  });
const swap = (effects) =>
  effects.map((e) => {
    if (e.type !== "DROP_SHADOW" && e.type !== "INNER_SHADOW") return e;
    // The importer rescales blur radii, so a layer is matched by type, offset, spread and color only.
    const match = DATA.shadowSwaps.find((s) => s.type === e.type && Math.abs(s.x - e.offset.x) < 0.01 && Math.abs(s.y - e.offset.y) < 0.01 && Math.abs((s.spread ?? 0) - (e.spread ?? 0)) < 0.01 && key(s.light, s.light.a) === key(e.color, e.color.a));
    return match ? { ...e, color: { r: match.dark.r, g: match.dark.g, b: match.dark.b, a: match.dark.a } } : e;
  });
for (const { page, pageName, light } of canvases) {
  // The Mac's page has its own colour, and so do its edges.
  const isMac = pageName === DATA.macPage;
  const pageColor = isMac ? DATA.macContent : DATA.background;
  // The importer rounds the Mac's half-point lines and borders up to 1.
  for (const n of isMac ? light.findAll(() => true) : []) {
    if (n.name === "Hairline") n.resize(n.width, 0.5);
    else if ("strokes" in n && n.strokes.length && n.type === "FRAME" && n.strokeWeight === 1) n.strokeWeight = 0.5;
  }
  paintEdges(light, pageColor.light, "light");
  light.fills = [{ type: "SOLID", color: DATA.board.lightCanvas }];
  light.setExplicitVariableModeForCollection(colorCol, lightMode);
  canvasHeader(light, pageName + " · Light", DATA.board.lightInk);
  const dark = light.clone();
  page.appendChild(dark);
  dark.name = "Dark";
  dark.x = 0;
  dark.y = light.height + 400;
  dark.fills = [{ type: "SOLID", color: DATA.board.darkCanvas }];
  dark.setExplicitVariableModeForCollection(colorCol, darkMode);
  for (const n of dark.findAll(() => true)) {
    if ("effects" in n && n.effects.length) n.effects = swap(n.effects);
    for (const key of isMac ? ["fills", "strokes"] : []) if (key in n && Array.isArray(n[key]) && n[key].length) n[key] = swapSystem(n[key]);
    // Canvas labels are literal ink, not tokens, so they flip by hand.
    if (n.type === "TEXT" && n.parent === dark) n.fills = [{ type: "SOLID", color: DATA.board.darkInk }];
    if (n.name === "group-title" && n.type === "TEXT") n.fills = [{ type: "SOLID", color: DATA.board.darkInk }];
    if (n.type === "TEXT" && n.parent && n.parent.name === "group-title") n.fills = [{ type: "SOLID", color: DATA.board.darkInk }];
  }
  const darkHeader = dark.children.find((n) => n.type === "TEXT" && n.characters === pageName + " · Light");
  if (darkHeader) darkHeader.characters = pageName + " · Dark";
  paintEdges(dark, pageColor.dark, "dark");
}

// Components get a Dark copy too, below the Light one, so every component is checked in both modes.
const compFrames = componentsPage.children.filter((n) => n.type === "FRAME" || n.type === "TEXT");
if (compFrames.length) {
  const compBottom = Math.max(...compFrames.map((n) => n.y + n.height));
  for (const node of compFrames) {
    const copy = node.clone();
    componentsPage.appendChild(copy);
    copy.y = node.y + compBottom + 400;
    if (copy.type === "FRAME") {
      copy.name = node.name + " · Dark";
      copy.setExplicitVariableModeForCollection(colorCol, darkMode);
      for (const n of [copy, ...copy.findAll(() => true)]) if ("effects" in n && n.effects.length) n.effects = swap(n.effects);
      paintEdges(copy, DATA.background.dark);
    }
  }
}

const pagePath = (node) => {
  const names = [];
  for (let n = node.parent; n && n.type !== "PAGE"; n = n.parent) names.push(n.name);
  return names;
};
// Sheet frames pin Light; a copied screen labelled "… · Dark" gets the Dark mode, its shadows and edges.
for (const page of sheetPages) {
  for (const node of page.children) if (node.type === "FRAME") node.setExplicitVariableModeForCollection(colorCol, lightMode);
  paintEdges(page, DATA.background.light);
  // The Mac slides' edges fade into the Mac's own page colour.
  for (const slide of page.children.filter((n) => n.name.startsWith("Mac / "))) paintEdges(slide, DATA.macContent.light, "light");
  for (const frame of page.findAll((n) => n.type === "FRAME" && / · Dark$/.test(n.name))) {
    frame.setExplicitVariableModeForCollection(colorCol, darkMode);
    const isMac = pagePath(frame).some((name) => name.startsWith("Mac / "));
    for (const n of [frame, ...frame.findAll(() => true)]) {
      if ("effects" in n && n.effects.length) n.effects = swap(n.effects);
      for (const key of isMac ? ["fills", "strokes"] : []) if (key in n && Array.isArray(n[key]) && n[key].length) n[key] = swapSystem(n[key]);
    }
    paintEdges(frame, isMac ? DATA.macContent.dark : DATA.background.dark, "dark");
  }
}

const storeSlides = sheetPages.find((p) => p.name === DATA.store.page);
const postersPage = sheetPages.find((p) => p.name === DATA.store.postersPage);
const framesOf = (page) => (page ? page.children.filter((n) => n.type === "FRAME") : []);

// Store and share images: the glow fades out.
for (const image of [...framesOf(storeSlides), ...framesOf(postersPage)]) {
  for (const glow of image.findAll((n) => n.name === "Glow")) {
    const { color } = glow.fills[0];
    const stop = (position, a) => ({ position, color: { ...color, a } });
    glow.fills = [{ type: "GRADIENT_RADIAL", gradientTransform: [[1, 0, 0], [0, 1, 0]], gradientStops: [stop(0, 1), stop(0.45, 0.5), stop(1, 0)] }];
  }
}

// Scales a device and keeps every line's wrap, which Inter's optical sizes would change.
const rescaleText = (node, factor) => {
  const { max, min, em } = DATA.store.optical;
  const widening = (size) => (em * (max - Math.min(max, Math.max(min, size)))) / (max - min);
  const texts = node.findAll((n) => n.type === "TEXT");
  const before = texts.map((n) => widening(n.fontSize));
  node.rescale(factor);
  texts.forEach((n, i) => {
    n.letterSpacing = { unit: "PIXELS", value: n.letterSpacing.value - (widening(n.fontSize) - before[i]) * n.fontSize };
  });
};

// App Store slides (90-app-store.html): each device is scaled to its slide and gets its frame.
const isDevice = (n) => n.name in DATA.store.devices;
for (const slide of framesOf(storeSlides)) {
  const device = slide.findOne(isDevice);
  if (!device) continue;
  const spec = DATA.store.devices[device.name];
  // The import makes it a column: free placement, or the layers added below would stack under the screen.
  device.layoutMode = "NONE";
  device.clipsContent = false;
  device.fills = [];
  const isDark = device.children.some((n) => / · Dark$/.test(n.name));
  const layer = (name, [x, y, w, h], corners) => {
    const r = figma.createRectangle();
    r.name = name;
    r.resize(w, h);
    [r.topLeftRadius, r.topRightRadius, r.bottomRightRadius, r.bottomLeftRadius] = corners;
    r.fills = [{ type: "SOLID", color: { r: 0, g: 0, b: 0 } }];
    device.appendChild(r);
    r.x = x;
    r.y = y;
    return r;
  };
  if (spec.bezels && DATA.store.hasBezels) {
    const image = figma.createImage(figma.base64Decode(spec.bezels[isDark ? "dark" : "light"]));
    const bezel = layer("Bezel", [0, 0, device.width, device.height], [0, 0, 0, 0]);
    bezel.fills = [{ type: "IMAGE", scaleMode: "FILL", imageHash: image.hash }];
    // Black behind the screen: the glow would show through the seam between it and the PNG.
    const [[left, top, right, bottom], corners] = spec.body;
    const inset = 5;
    device.insertChild(0, layer("Backing", [left + inset, top + inset, device.width - left - right - 2 * inset, device.height - top - bottom - 2 * inset], corners));
  } else if (spec.body) {
    const [[left, top, right, bottom], corners] = spec.body;
    const body = layer("Body", [left, top, device.width - left - right, device.height - top - bottom], corners);
    body.strokes = [{ type: "SOLID", color: DATA.board.deviceEdge }];
    body.strokeWeight = 2;
    device.insertChild(0, body);
    if (spec.island) layer("Dynamic Island", spec.island, Array(4).fill(spec.island[3] / 2));
    if (spec.base) layer("Base", spec.base, [4, 4, 30, 30]).fills = [{ type: "SOLID", color: DATA.board.deviceBase }];
  }
  // The iPhone slides wrap well as they are.
  if (spec.island) device.rescale(spec.width / device.width);
  else rescaleText(device, spec.width / device.width);
  device.x = (slide.width - device.width) / 2;
  device.y = slide.height - spec.bottom - device.height;
}

// Store art and posters (91-posters.html): each device is a copy of a store slide's, so no set shows a different screen.
for (const box of [...framesOf(storeSlides), ...framesOf(postersPage)].flatMap((image) => image.findAll((n) => n.name.startsWith("Copy of ")))) {
  const slide = framesOf(storeSlides).find((n) => n.name === box.name.replace("Copy of ", ""));
  if (!slide) throw new Error("no store slide for " + box.name);
  const copy = slide.findOne(isDevice).clone();
  box.layoutMode = "NONE";
  box.clipsContent = false;
  box.appendChild(copy);
  rescaleText(copy, box.width / copy.width);
  copy.x = 0;
  copy.y = 0;
}

if (DATA.isFullBuild) {
  for (const [device, frames] of Object.entries(DATA.devices)) {
    // A device that already has screens keeps its canvases instead of the empty templates.
    if (screenPageNames.includes(device)) continue;
    const p = pageNamed(device);
    let x = 0;
    for (const [name, w, h] of frames) {
      const f = figma.createFrame();
      f.name = name + " / template";
      f.resize(w, h);
      f.x = x;
      f.fills = [figma.variables.setBoundVariableForPaint({ type: "SOLID", color: { r: 0, g: 0, b: 0 } }, "color", byName.background)];
      f.setExplicitVariableModeForCollection(colorCol, lightMode);
      p.appendChild(f);
      x += w + 120;
    }
  }

  // App Store: one row per device class at the exact pixel sizes; a slide not drawn yet is an empty, numbered slot.
  const store = storeSlides ?? pageNamed(DATA.store.page);
  store.children.filter((n) => n.name === "group-title").forEach((n) => n.remove());
  let storeY = 0;
  for (const [label, w, h, count] of DATA.appStore) {
    const title = figma.createText();
    title.fontName = { family: "Inter", style: "Bold" };
    title.characters = label + " · " + w + "×" + h + " px";
    title.fontSize = 96;
    store.appendChild(title);
    title.y = storeY;
    for (let i = 0; i < count; i++) {
      const name = label + " / " + (i + 1);
      let f = store.children.find((n) => n.name === name);
      if (!f) {
        f = figma.createFrame();
        f.name = name;
        f.resize(w, h);
        f.fills = [{ type: "SOLID", color: DATA.board.slot }];
        store.appendChild(f);
      }
      f.x = i * (w + 160);
      f.y = storeY + 200;
    }
    storeY += h + 600;
  }
  let artX = 0;
  for (const art of store.children.filter((n) => n.name.startsWith("Store art / "))) {
    art.x = artX;
    art.y = storeY;
    artX += art.width + 160;
  }

  // Posters: one row per poster, every shape of it side by side.
  if (postersPage) postersPage.children.filter((n) => n.name === "group-title").forEach((n) => n.remove());
  const posters = framesOf(postersPage);
  const posterNames = [...new Set(posters.map((n) => n.name.replace(/ · [^·]+$/, "")))];
  let posterY = 0;
  for (const name of posterNames) {
    const title = figma.createText();
    title.fontName = { family: "Inter", style: "Bold" };
    title.characters = name;
    title.fontSize = 72;
    postersPage.appendChild(title);
    title.y = posterY;
    const row = posters.filter((n) => n.name.startsWith(name + " · "));
    let posterX = 0;
    for (const poster of row) {
      poster.x = posterX;
      poster.y = posterY + 140;
      posterX += poster.width + 120;
    }
    posterY += 140 + Math.max(...row.map((n) => n.height)) + 240;
  }
${tokensPageCode()}
  const order = ["Tokens", ...sheetPages.map((p) => p.name).filter((name) => name !== DATA.store.page && name !== DATA.store.postersPage), DATA.componentsPage, DATA.iphonePage, ...Object.keys(DATA.devices), DATA.store.page, DATA.store.postersPage];
  order
    .map((name) => figma.root.children.find((p) => p.name === name))
    .filter(Boolean)
    .forEach((p, i) => figma.root.insertChild(i, p));
}
return { screens: canvases.reduce((sum, c) => sum + c.light.children.filter((n) => n.type === "FRAME").length, 0), bound, warnings, pages: figma.root.children.map((p) => p.name) };
`;
}

// Tokens: color swatches bound to the variables in both modes, then the spacing scale and the radii.
function tokensPageCode() {
  return `
const solid = { type: "SOLID", color: { r: 0, g: 0, b: 0 } };
const bindPaint = (v) => figma.variables.setBoundVariableForPaint(solid, "color", v);
const text = (parent, chars, size, x, y, style, colorVar) => {
  const t = figma.createText();
  t.fontName = { family: "Inter", style };
  t.characters = chars;
  t.fontSize = size;
  t.fills = [bindPaint(colorVar ?? byName.foreground)];
  t.x = x;
  t.y = y;
  parent.appendChild(t);
  return t;
};
const tokensPage = pageNamed("Tokens");
const colorVars = vars.filter((v) => v.variableCollectionId === colorCol.id);
const SW = 132, SH = 92, PER_ROW = 8, GAP = 12;
let boardX = 0;
for (const modeName of ["Light", "Dark"]) {
  const f = figma.createFrame();
  f.name = "Color / " + modeName;
  tokensPage.appendChild(f);
  const rows = Math.ceil(colorVars.length / PER_ROW);
  f.resize(PER_ROW * (SW + GAP) + 48 - GAP, rows * (SH + 28 + GAP) + 96);
  f.x = boardX;
  f.fills = [bindPaint(byName.background)];
  f.setExplicitVariableModeForCollection(colorCol, colorCol.modes.find((m) => m.name === modeName).modeId);
  text(f, "Color — " + modeName, 28, 24, 24, "Semi Bold");
  colorVars.forEach((v, i) => {
    const cx = 24 + (i % PER_ROW) * (SW + GAP);
    const cy = 80 + Math.floor(i / PER_ROW) * (SH + 28 + GAP);
    const r = figma.createRectangle();
    r.name = v.name;
    r.resize(SW, SH);
    r.cornerRadius = 14;
    r.fills = [bindPaint(v)];
    r.strokes = [bindPaint(byName.separator)];
    r.strokeWeight = 1;
    r.x = cx;
    r.y = cy;
    f.appendChild(r);
    const label = text(f, v.name, 11, cx, cy + SH + 6, "Regular", byName["label-secondary"]);
    label.resize(SW, label.height);
    label.textAutoResize = "HEIGHT";
  });
  boardX += f.width + 80;
}
let rowY = Math.ceil(colorVars.length / PER_ROW) * (SH + 28 + GAP) + 96 + 80;
for (const [name, kind] of [["Spacing", "bar"], ["Radius", "box"]]) {
  const col = figma.variables.getLocalVariableCollections().find((c) => c.name === name);
  const list = vars.filter((v) => v.variableCollectionId === col.id);
  const f = figma.createFrame();
  f.name = name;
  tokensPage.appendChild(f);
  f.y = rowY;
  f.fills = [bindPaint(byName.card)];
  f.setExplicitVariableModeForCollection(colorCol, lightMode);
  text(f, name + " (pt, NativeWind 14px rem)", 28, 24, 24, "Semi Bold");
  let y = 80, x = 24;
  for (const v of list) {
    const value = Object.values(v.valuesByMode)[0];
    const r = figma.createRectangle();
    if (kind === "bar") {
      r.resize(Math.max(1, Math.min(value, 600)), 16);
      r.cornerRadius = 4;
      r.fills = [bindPaint(byName.primary)];
      r.x = 140;
      r.y = y;
      text(f, v.name + " = " + value, 12, 24, y, "Regular");
      y += 26;
    } else {
      r.resize(88, 88);
      r.cornerRadius = Math.min(value, 44);
      r.fills = [bindPaint(byName["fill-secondary"])];
      r.x = x;
      r.y = y;
      text(f, v.name + " = " + value, 12, x, y + 96, "Regular");
      x += 120;
    }
    f.appendChild(r);
  }
  f.resize(kind === "bar" ? 780 : x, kind === "bar" ? y + 24 : y + 154);
  rowY += f.height + 80;
}
`;
}

// Light → Dark pairs of the glass, sheet and drawer shadow layers, read from tokens.boxShadow so they never drift.
function hexColor(text) {
  const n = (i) => parseInt(text.slice(i, i + 2), 16) / CHANNEL_MAX;
  return { r: n(1), g: n(3), b: n(5) };
}

function shadowSwaps() {
  const parseColor = (text) => {
    if (text.startsWith("#")) return { ...hexColor(text), a: 1 };
    const [r, g, b, a = 1] = text
      .match(/\(([^)]+)\)/)[1]
      .split(",")
      .map(Number);
    return { r: r / CHANNEL_MAX, g: g / CHANNEL_MAX, b: b / CHANNEL_MAX, a };
  };
  const layers = (recipe) =>
    recipe.split(/,(?![^(]*\))/).map((part) => {
      const isInset = /inset/.test(part);
      const nums = part
        .replace("inset", "")
        .trim()
        .match(/-?[\d.]+px|-?[\d.]+(?=\s)|0(?=\s)/g)
        .map(parseFloat);
      const color = part.match(/(#[0-9a-f]{6}|rgba?\([^)]+\))/i)[1];
      return {
        type: isInset ? "INNER_SHADOW" : "DROP_SHADOW",
        x: nums[0],
        y: nums[1],
        spread: nums[3] ?? 0,
        color: parseColor(color),
      };
    });
  const { glass, glassContained, sheet, pageEdge } = loadTokensModule().boxShadow;
  const recipes = [
    [`${glass.light.ring}, ${glass.light.highlight}`, `${glass.dark.ring}, ${glass.dark.highlight}`],
    [glassContained.light.ring, glassContained.dark.ring],
    [sheet.light, sheet.dark],
    [pageEdge.light, pageEdge.dark],
  ];
  // Paired by geometry, not position: Dark may drop a layer (the glass hairline), which then fades out instead.
  return recipes.flatMap(([light, dark]) =>
    layers(light).map((l) => {
      const twin = layers(dark).find((d) => d.type === l.type && d.x === l.x && d.y === l.y && d.spread === l.spread);
      return {
        type: l.type,
        x: l.x,
        y: l.y,
        spread: l.spread,
        light: l.color,
        dark: twin === undefined ? { ...l.color, a: 0 } : twin.color,
      };
    }),
  );
}

// The devices with their bezel PNGs as base64, only when asked for: Apple's licence forbids redistributing them in quock.fig.
function storeDevices() {
  const read = (file) => fs.readFileSync(path.join(BEZELS_DIR, file)).toString("base64");
  return Object.fromEntries(
    Object.entries(STORE_DEVICES).map(([name, { bezels, ...spec }]) => [
      name,
      hasBezels && bezels
        ? { ...spec, bezels: { light: read(bezels.light), dark: read(bezels.dark) } }
        : spec,
    ]),
  );
}

async function main() {
  const outFile = path.resolve(argValue("--out") ?? FIG_FILE);
  const target = path.resolve(pngDir ?? outFile);
  if (hasBezels && !path.relative(ROOT, target).startsWith(".."))
    throw new Error("--bezels writes outside this repository only: give --out <file> or --png <dir> a path outside it.");
  const devices = storeDevices();
  const sources = readSources();
  const { light, dark } = colorVariables();
  const rgb = (v) => ({
    r: v.components[0],
    g: v.components[1],
    b: v.components[2],
  });
  const background = {
    light: rgb(light.background),
    dark: rgb(dark.background),
  };
  const raised = {
    light: rgb(light["surface-raised"]),
    dark: rgb(dark["surface-raised"]),
  };
  const macContent = { light: rgb(light["mac-content"]), dark: rgb(dark["mac-content"]) };
  const colors = sentinels(light);
  // A system paint that equals a token's stand-in would be bound to that token and lose its own Dark twin.
  for (const { r, g, b } of Object.values(colors)) {
    const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
    if (MAC_SYSTEM[hex]) throw new Error(`MAC_SYSTEM ${hex} is a token's stand-in; change it by one`);
  }
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "quock-design-"));
  const css = path.join(work, "bundle.css");
  fs.writeFileSync(css, await compileCss(bundleHtml(sources), colors));
  const fig = pngDir ? path.join(work, "preview.fig") : outFile;

  const parts = importParts(sources).map((part, i) => {
    const html = path.join(work, `bundle-${i}.html`);
    fs.writeFileSync(html, bundleHtml(part));
    return { html, fig: path.join(work, `bundle-${i}.fig`) };
  });
  // Loaded before the first import, so a missing install fails at once and not minutes later.
  const openPencil = parts.length > 1 ? await loadOpenPencil() : null;
  for (const part of parts) run("openpencil", ["import", part.html, "--css", css, "-o", part.fig]);
  if (openPencil === null) fs.copyFileSync(parts[0].fig, fig);
  else await joinFigs(openPencil, parts.map((part) => part.fig), fig);
  // Previews reuse the committed tokens so several can run at once without rewriting design/tokens/.
  if (!pngDir)
    run("node", [path.join(ROOT, "design/scripts/export-tokens.cjs")]);
  const tokenFiles = [];
  const collect = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) collect(full);
      else
        tokenFiles.push({
          path: path.relative(TOKENS_DIR, full),
          text: fs.readFileSync(full, "utf8"),
        });
    }
  };
  collect(TOKENS_DIR);
  fs.writeFileSync(
    path.join(work, "tokens.json"),
    JSON.stringify({ files: tokenFiles }),
  );
  run("openpencil", [
    "tool",
    "call",
    "import_design_tokens",
    fig,
    "--args-file",
    path.join(work, "tokens.json"),
    "--write",
  ]);

  const glassBlur = Object.fromEntries(
    Object.entries(GLASS_BLUR).map(([k, v]) => [k, v * BLUR_PER_INTENSITY]),
  );
  const code = postProcessCode({
    sentinels: colors,
    iphonePage: IPHONE_PAGE,
    componentsPage: COMPONENTS_PAGE,
    devices: DEVICES,
    appStore: APP_STORE,
    store: { page: STORE_PAGE, postersPage: POSTERS_PAGE, optical: INTER_OPTICAL, devices, hasBezels },
    isFullBuild: !pngDir,
    background,
    raised,
    macContent,
    macPage: SCREEN_PAGES.mac,
    glassBlur,
    shadowSwaps: shadowSwaps(),
    macSystem: Object.fromEntries(Object.entries(MAC_SYSTEM).map(([light, dark]) => [light, hexColor(dark)])),
    channelMax: CHANNEL_MAX,
    board: BOARD,
  });
  const result = run(
    "openpencil",
    ["eval", fig, "--stdin", "--write", "--json"],
    { input: code },
  );
  console.info(result.trim().split("\n").slice(0, RESULT_SUMMARY_LINES).join("\n"));

  if (pngDir) {
    fs.mkdirSync(pngDir, { recursive: true });
    const pages = [];
    for (const source of sources)
      if (source.kind === "screens" && !pages.includes(source.page))
        pages.push(source.page);
    if (sources.some((source) => source.kind === "comp"))
      pages.push(COMPONENTS_PAGE);
    for (const source of sources)
      if (source.kind === "sheet") pages.push(source.title);
    for (const page of pages) {
      const out = path.join(pngDir, `${page.replace(/[^\w]+/g, "-")}.png`);
      // The rasteriser stops at 64M pixels, so a tall page (every model state at once) halves until it fits.
      let scale = 1;
      for (;;) {
        try {
          run(
            "openpencil",
            ["export", fig, "--page", page, "-s", String(scale), "-o", out],
            { stdio: "pipe" },
          );
          break;
        } catch (error) {
          if (
            scale <= MIN_PREVIEW_SCALE ||
            !/at most \d+ pixels/.test(String(error.stderr ?? error.message))
          )
            throw error;
          scale /= 2;
        }
      }
      console.info(`Preview: ${out}${scale < 1 ? ` (scale ${scale})` : ""}`);
    }
  }
  if (!process.env.KEEP_WORK) fs.rmSync(work, { recursive: true, force: true });
  else console.info(`Kept ${work}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
