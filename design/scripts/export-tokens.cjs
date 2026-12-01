// Writes the app's design values as W3C design token files, so design/quock.fig uses the exact values the code renders.
// Run `node design/scripts/export-tokens.cjs`; add `--import` to also load them into design/quock.fig through the OpenPencil CLI.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const Module = require("node:module");
const ts = require("typescript");
const resolveConfig = require("tailwindcss/resolveConfig");

// `module.path` is this script's folder; the lint config knows CommonJS `module` but not `__dirname`.
const ROOT = path.resolve(module.path, "../..");
const OUT_DIR = path.join(ROOT, "design/tokens");
const FIG_FILE = path.join(ROOT, "design/quock.fig");
// NativeWind inlines rem at 14px (metro default), so a stock class renders at 14px per rem, not the web's 16.
const REM_PX = 14;
const SYSTEM_FONT = "SF Pro";
// Apple's Emphasized tiers: titles 2 and up take bold, everything smaller takes semibold (AGENTS.md §Design system).
const BOLD_STYLES = new Set(["title-2", "title-1", "large-title"]);
const WEIGHT = { regular: 400, semibold: 600, bold: 700 };

const colors = require(path.join(ROOT, "src/lib/design/colors.cjs"));
const theme = resolveConfig(
  require(path.join(ROOT, "tailwind.config.js")),
).theme;
const tokens = loadTokensModule(path.join(ROOT, "src/lib/design/tokens.ts"));

// tokens.ts imports colors through the `@/` alias, so it is transpiled and given a require that resolves that alias.
function loadTokensModule(file) {
  const { outputText } = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  const mod = new Module(file);
  mod.filename = file;
  mod.paths = Module._nodeModulePaths(path.dirname(file));
  mod.require = (id) =>
    require(id.startsWith("@/") ? path.join(ROOT, "src", id.slice(2)) : id);
  mod._compile(outputText, file);
  return mod.exports;
}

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
      components: [r / 255, g / 255, b / 255],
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
  for (const [name, [size, { lineHeight, letterSpacing }]] of Object.entries(
    theme.fontSize,
  )) {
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
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(group, null, 2) + "\n");
  return file;
}

const written = [];
for (const [mode, group] of Object.entries(colorModes()))
  written.push(writeCollection("Color", mode, group));
written.push(writeCollection("Typography", "Value", typography()));
written.push(writeCollection("Spacing", "Value", scale(theme.spacing)));
written.push(writeCollection("Radius", "Value", scale(theme.borderRadius)));
written.push(writeCollection("Layout", "Value", layout()));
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
    fs.mkdtempSync(path.join(require("node:os").tmpdir(), "quock-tokens-")),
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
