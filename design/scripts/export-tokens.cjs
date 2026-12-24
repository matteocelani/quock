// Writes the app's design values as W3C design token files, so design/quock.fig uses the exact values the code renders.
// Run `node design/scripts/export-tokens.cjs`; `--check` fails on stale files and `--import` also loads them into design/quock.fig.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const resolveConfig = require("tailwindcss/resolveConfig");
const { loadTokensModule } = require("./load-tokens.cjs");

// `module.path` is this script's folder; the lint config knows CommonJS `module` but not `__dirname`.
const ROOT = path.resolve(module.path, "../..");
const OUT_DIR = path.join(ROOT, "design/tokens");
const FIG_FILE = path.join(ROOT, "design/quock.fig");
const isCheck = process.argv.includes("--check");
if (isCheck && process.argv.includes("--import"))
  throw new Error("--check cannot be combined with --import");
// NativeWind inlines rem at 14px (metro default), so a stock class renders at 14px per rem, not the web's 16.
const REM_PX = 14;
const SYSTEM_FONT = "SF Pro";
// Apple's Emphasized tiers: titles 2 and up take bold, everything smaller takes semibold (AGENTS.md §Design system).
const BOLD_STYLES = new Set(["title-2", "title-1", "large-title"]);
const WEIGHT = { regular: 400, semibold: 600, bold: 700 };
const CHANNEL_MAX = 255;

const colors = require(path.join(ROOT, "src/lib/design/colors.cjs"));
const { designTracking, ...tailwindConfig } = require(path.join(ROOT, "tailwind.config.js"));
const theme = resolveConfig(tailwindConfig).theme;
const tokens = loadTokensModule();

function kebab(name) {
  return name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
}

function colorToken(value) {
  const rgba = value.match(/^rgba?\(([^)]+)\)$/);
  const parts = rgba
    ? rgba[1].split(",").map(Number)
    : [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16)).concat(1);
  const [r, g, b, alpha = 1] = parts;
  const hex =
    "#" +
    [r, g, b]
      .map((c) => c.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
  return {
    $type: "color",
    $value: {
      colorSpace: "srgb",
      components: [r / CHANNEL_MAX, g / CHANNEL_MAX, b / CHANNEL_MAX],
      alpha,
      hex,
    },
  };
}

function isColor(value) {
  return typeof value === "string" && /^(#[0-9a-f]{6}|rgba?\()/i.test(value);
}

function dimension(px) {
  return { $type: "dimension", $value: { value: px, unit: "px" } };
}

function toPx(cssLength) {
  const num = parseFloat(cssLength);
  return cssLength.endsWith("rem") ? num * REM_PX : num;
}

// Sets `value` at a slash path inside a nested token group.
function put(group, keys, value) {
  const last = keys[keys.length - 1];
  const parent = keys
    .slice(0, -1)
    .reduce((node, key) => (node[key] ??= {}), group);
  parent[last] = value;
}

function colorModes() {
  const modes = { Light: {}, Dark: {} };
  for (const [mode, palette] of [
    ["Light", colors.__light],
    ["Dark", colors.__dark],
  ]) {
    for (const [name, value] of Object.entries(palette)) {
      if (isColor(value)) put(modes[mode], [kebab(name)], colorToken(value));
    }
    for (const [name, value] of Object.entries(palette.syntax)) {
      put(modes[mode], ["syntax", kebab(name)], colorToken(value));
    }
  }
  // Component tints keyed by theme (glass orb and toolbar) join the same Light/Dark modes.
  walk(tokens.componentLayout, [], (keys, value) => {
    const modeIndex = keys.findIndex(
      (key) => key === "light" || key === "dark",
    );
    if (modeIndex === -1 || !isColor(value)) return;
    const mode = keys[modeIndex] === "light" ? "Light" : "Dark";
    const rest = keys.filter((_, i) => i !== modeIndex);
    put(modes[mode], ["component", ...rest.map(kebab)], colorToken(value));
  });
  return modes;
}

function walk(node, keys, visit) {
  for (const [key, value] of Object.entries(node)) {
    if (value !== null && typeof value === "object" && !Array.isArray(value))
      walk(value, [...keys, key], visit);
    else visit([...keys, key], value);
  }
}

function typography() {
  const group = {};
  for (const [name, [size, { lineHeight }]] of Object.entries(theme.fontSize)) {
    const letterSpacing = designTracking[name];
    const sizePx = toPx(size);
    // Only the iOS ramp is px-defined; stock rem tiers are left out so designers reach for the ramp.
    if (!size.endsWith("px")) continue;
    const base = {
      fontFamily: SYSTEM_FONT,
      fontSize: { value: sizePx, unit: "px" },
      lineHeight: toPx(lineHeight) / sizePx,
      letterSpacing: { value: toPx(letterSpacing), unit: "px" },
    };
    const emphasized = BOLD_STYLES.has(name) ? WEIGHT.bold : WEIGHT.semibold;
    // Headline is body-sized but ships semibold, so its default weight is already the emphasized one.
    const regular = name === "headline" ? emphasized : WEIGHT.regular;
    put(group, [name, "regular"], {
      $type: "typography",
      $value: { ...base, fontWeight: regular },
    });
    put(group, [name, "emphasized"], {
      $type: "typography",
      $value: { ...base, fontWeight: emphasized },
    });
  }
  return group;
}

function scale(values) {
  const group = {};
  for (const [name, value] of Object.entries(values)) {
    if (typeof value !== "string" || !/(px|rem)$/.test(value)) continue;
    put(
      group,
      [name === "DEFAULT" ? "default" : name.replace(".", "_")],
      dimension(toPx(value)),
    );
  }
  return group;
}

function layout() {
  const group = {};
  const sources = {
    iconSize: tokens.iconSize,
    strokeWidth: tokens.strokeWidth,
    size: tokens.size,
    componentLayout: tokens.componentLayout,
    sheetPrimitive: tokens.sheetPrimitive,
  };
  walk(sources, [], (keys, value) => {
    if (typeof value === "number")
      put(group, keys, { $type: "number", $value: value });
  });
  return group;
}

function writeCollection(collection, mode, group) {
  const file = path.join(OUT_DIR, collection, `${mode}.tokens.json`);
  const text = JSON.stringify(group, null, 2) + "\n";
  if (isCheck) {
    if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== text)
      stale.push(path.relative(ROOT, file));
    return file;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
}

const written = [];
const stale = [];
const unexpected = [];
for (const [mode, group] of Object.entries(colorModes()))
  written.push(writeCollection("Color", mode, group));
written.push(writeCollection("Typography", "Value", typography()));
written.push(writeCollection("Spacing", "Value", scale(theme.spacing)));
written.push(writeCollection("Radius", "Value", scale(theme.borderRadius)));
written.push(writeCollection("Layout", "Value", layout()));
if (isCheck) {
  const collectUnexpected = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) collectUnexpected(file);
      else if (!written.includes(file))
        unexpected.push(path.relative(ROOT, file));
    }
  };
  if (fs.existsSync(OUT_DIR)) collectUnexpected(OUT_DIR);
  for (const file of stale)
    console.error(
      `✖ ${file} is out of date: run \`node design/scripts/export-tokens.cjs\` and commit it`,
    );
  for (const file of unexpected)
    console.error(`✖ ${file} is no longer generated: remove the obsolete file`);
  const failureCount = stale.length + unexpected.length;
  console.info(`Checked ${written.length} token files, ${failureCount} stale`);
  if (failureCount) process.exitCode = 1;
} else
  console.info(
    `Wrote ${written.length} token files to ${path.relative(ROOT, OUT_DIR)}/`,
  );

if (process.argv.includes("--import")) {
  if (!fs.existsSync(FIG_FILE))
    throw new Error(`${path.relative(ROOT, FIG_FILE)} not found`);
  const files = written.map((file) => ({
    path: path.relative(OUT_DIR, file),
    text: fs.readFileSync(file, "utf8"),
  }));
  // The CLI's `--args-file -` does not read stdin in 0.17, so the arguments go through a temp file.
  const argsFile = path.join(
    fs.mkdtempSync(path.join(os.tmpdir(), "quock-tokens-")),
    "args.json",
  );
  fs.writeFileSync(argsFile, JSON.stringify({ files }));
  const output = execFileSync(
    "openpencil",
    [
      "tool",
      "call",
      "import_design_tokens",
      FIG_FILE,
      "--args-file",
      argsFile,
      "--write",
    ],
    { encoding: "utf8" },
  );
  fs.rmSync(path.dirname(argsFile), { recursive: true, force: true });
  console.info(output.trim());
}
