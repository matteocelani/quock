// Writes design/SCREENS.md, one entry per frame of design/v2/*.html, from its spec comment, DESIGN.md and code markers.
// Node only; `--check` fails on a stale file, a marker to no frame, a frame DESIGN.md cannot map, or an iPhone frame without its twins.
const fs = require("node:fs");
const path = require("node:path");
const { readFrame, sourceOf } = require("./device-frames.cjs");

// `module.path` is this script's folder; the lint config knows CommonJS `module` but not `__dirname`.
const ROOT = path.resolve(module.path, "../..");
const V2_DIR = path.join(ROOT, "design/v2");
const OUT = path.join(ROOT, "design/SCREENS.md");
const CODE_DIRS = ["app", "src", "modules"];
const CODE_FILE = /\.(tsx?|jsx?|swift|kt|m{1,2})$/;
const DEVICES = { duo: "iPhone Duo", ipad: "iPad", mac: "Mac" };
// The devices that draw every iPhone screen, by frame class; a folded pose does not count.
const FULL_SETS = {
  "screen-ipad-13-landscape": "iPad 13 landscape",
  "screen-duo-outer": "Duo closed",
  "screen-duo-inner-landscape": "Duo open landscape",
};
const IPHONE_SCREENS = /^[0-7]\d-[\w-]+\.html$/;
// Boards about the app, not screens of it.
const NO_TWIN = new Set(["Toasts · catalog", "System · flow", "System · behaviour spec"]);
// Frame ids start with a pose prefix on some devices; the area that picks the code target follows it.
const POSE_PREFIXES = new Set(["Outer", "Inner", "Inner portrait", "Book", "Tabletop"]);
// Mac kit tags that only live inside another one.
const INNER_TAGS = new Set(["section", "row", "status", "menu-title", "menu-item", "menu-rule", "model", "setting"].map((name) => `kit-mac-${name}`));
// A marker is a comment of its own: `// design: <file>#<id>` or `{/* design: <file>#<id> */}`.
const MARKER = /^\s*(?:\/\/|\{?\/\*)\s*design:\s*([\w.-]+\.html)#([^\n*]+?)\s*(?:\*\/\}?)?\s*$/gm;
const COMMENT_OPEN = "<!--";
const COMMENT_CLOSE = "-->";

// Rows of the DESIGN.md table that follows `heading`: first cell → second cell, each backticked name its own key.
function designTable(heading) {
  const lines = fs.readFileSync(path.join(ROOT, "DESIGN.md"), "utf8").split("\n");
  const start = lines.indexOf(heading);
  if (start < 0) throw new Error(`DESIGN.md has no "${heading}" heading`);
  const map = new Map();
  let isBody = false;
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith("## ")) break;
    const cells = line.split("|").map((cell) => cell.trim());
    if (cells.length < 4) continue;
    // Rows count only after the `| --- |` separator, so the header row is never read as data.
    if (/^-+$/.test(cells[1])) isBody = true;
    if (!isBody || /^-+$/.test(cells[1])) continue;
    const keys = [...cells[1].matchAll(/`([^`]+)`/g)].map((m) => m[1]);
    for (const key of keys.length ? keys : [cells[1]]) map.set(key, cells[2]);
  }
  return map;
}

function frames() {
  const files = fs.readdirSync(V2_DIR).filter((f) => f.endsWith(".html")).sort();
  const out = [];
  for (const file of files) {
    const html = fs.readFileSync(path.join(V2_DIR, file), "utf8");
    const title = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? file;
    const device = DEVICES[file.match(/\.(duo|ipad|mac)\.html$/)?.[1]] ?? "iPhone";
    const opens = [...html.matchAll(/<section\b[^>]*>/g)];
    opens.forEach((open, i) => {
      const id = open[0].match(/\bid="([^"]*)"/)?.[1] ?? "";
      const before = html.slice(0, open.index).replace(/\s+$/, "");
      const spec = before.endsWith(COMMENT_CLOSE)
        ? before.slice(before.lastIndexOf(COMMENT_OPEN) + COMMENT_OPEN.length, -COMMENT_CLOSE.length).trim()
        : "";
      const own = html.slice(open.index, opens[i + 1]?.index ?? html.length);
      // A device frame is built with what its iPhone frame holds.
      const frame = readFrame(own);
      const body = frame ? own + sourceOf(frame.from) : own;
      const families = new Set([...body.matchAll(/class="([^"]*)"/g)].flatMap((m) =>
        m[1].split(/\s+/).filter((c) => c.startsWith("q-")).map((c) => `q-${c.slice(2).split("-")[0]}`)));
      for (const [, tag] of body.matchAll(/<(kit-mac-[a-z-]+)/g)) if (!INNER_TAGS.has(tag)) families.add(tag);
      out.push({ file, title, device, id, key: `${file}#${id}`, spec, families: [...families].sort(), from: frame?.from, pose: frame?.pose, classes: open[0].match(/\bclass="([^"]*)"/)?.[1].split(/\s+/) ?? [] });
    });
  }
  return out;
}

function markers() {
  const found = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory() && entry.name !== "node_modules" && !entry.name.startsWith(".")) walk(full);
      else if (entry.isFile() && CODE_FILE.test(entry.name))
        for (const m of fs.readFileSync(full, "utf8").matchAll(MARKER))
          found.push({ key: `${m[1]}#${m[2].trim()}`, where: path.relative(ROOT, full) });
    }
  };
  for (const dir of CODE_DIRS) if (fs.existsSync(path.join(ROOT, dir))) walk(path.join(ROOT, dir));
  return found;
}

function areaOf(id) {
  const parts = id.split(" · ");
  if (POSE_PREFIXES.has(parts[0]) && parts.length > 1) return parts[1];
  return parts[0];
}

function main() {
  const errors = [];
  const classMap = designTable("## Design classes → code");
  const targets = designTable("## Code targets");
  const all = frames();
  const keys = new Set();
  for (const f of all) {
    if (keys.has(f.key)) errors.push(`duplicate frame key ${f.key}: give one of the frames another id`);
    keys.add(f.key);
    if (!f.id) errors.push(`${f.file}: a <section> has no id`);
    const hasTarget = /^\s*Code:/m.test(f.spec) || targets.has(areaOf(f.id));
    if (!hasTarget) errors.push(`${f.key}: area "${areaOf(f.id)}" has no row in DESIGN.md › Code targets`);
    for (const fam of f.families) if (!classMap.has(fam)) errors.push(`${f.key}: ${fam} is not in DESIGN.md › Design classes → code`);
  }
  for (const [className, name] of Object.entries(FULL_SETS)) {
    const drawn = new Set(all.filter((f) => f.classes.includes(className) && !f.pose).map((f) => f.from));
    for (const f of all)
      if (IPHONE_SCREENS.test(f.file) && !f.file.startsWith("00-") && !NO_TWIN.has(f.id) && !drawn.has(f.key))
        errors.push(`${f.key}: no twin on ${name}: add a <kit-frame from="${f.key}"> there`);
  }
  const found = markers();
  for (const m of found) if (!keys.has(m.key)) errors.push(`${m.where}: marker "design: ${m.key}" points to no frame`);

  const built = new Map();
  for (const m of found) built.set(m.key, [...(built.get(m.key) ?? []), m.where]);
  const missing = all.filter((f) => !f.spec);
  const lines = [
    "# SCREENS.md — every frame of the design",
    "",
    "Generated by `node design/scripts/catalogue.cjs` from `design/v2/*.html` and DESIGN.md. Never edit by hand: change",
    "the comment above the frame's `<section>` (the spec) or the DESIGN.md tables, then regenerate. Look a screen up by",
    "its key `file#id`; `/design-implement` (.agent/commands/design-implement.md) works from these entries.",
    "",
    `${all.length} frames · ${all.length - missing.length} with a spec · ${built.size} built (code carries the marker).`,
    "",
  ];
  let section = "";
  for (const f of all) {
    if (f.file !== section) {
      section = f.file;
      lines.push(`## ${f.title} — \`${f.file}\` (${f.device})`, "");
    }
    const code = f.spec.match(/^\s*Code:\s*(.+)$/m)?.[1] ?? targets.get(areaOf(f.id)) ?? "—";
    const uses = [...new Set(f.families.map((fam) => classMap.get(fam)).filter((c) => c && !/^no code/i.test(c)))];
    lines.push(
      `### ${f.id}`,
      `- **Key**: \`${f.key}\``,
      `- **Spec**: ${f.spec.replace(/^\s*Code:.*$/m, "").replace(/\s*\n\s*/g, " ").trim() || "_No spec yet: write the comment above this frame._"}`,
      `- **Code target**: ${code}`,
      `- **Builds with**: ${uses.join(" · ") || "—"}`,
      `- **Built**: ${built.get(f.key)?.map((w) => `\`${w}\``).join(", ") ?? "not yet"}`,
      "",
    );
  }
  const text = lines.join("\n");
  if (process.argv.includes("--check")) {
    if (!fs.existsSync(OUT) || fs.readFileSync(OUT, "utf8") !== text)
      errors.push("design/SCREENS.md is out of date: run `node design/scripts/catalogue.cjs` and commit it");
  } else fs.writeFileSync(OUT, text);
  for (const e of errors) console.error(`✖ ${e}`);
  console.info(`${all.length} frames, ${missing.length} without a spec, ${built.size} built, ${errors.length} errors`);
  if (errors.length) process.exitCode = 1;
}

main();
