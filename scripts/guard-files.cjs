// Shared by scripts/check-imports.cjs and scripts/check-ledger.cjs: the app's source files, parsed once, and the ledgers.
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

// `module.path` is this script's folder; the lint config knows CommonJS `module` but not `__dirname`.
const ROOT = path.resolve(module.path, "..");
const SOURCE_DIRS = ["app", "src"];

function walk(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith(".d.ts")) out.push(full);
  }
  return out;
}

function listSourceFiles() {
  const files = [];
  for (const dir of SOURCE_DIRS) {
    const full = path.join(ROOT, dir);
    if (fs.existsSync(full)) walk(full, files);
  }
  return files.map(toRel).sort();
}

function toRel(file) {
  return path.relative(ROOT, file).split(path.sep).join("/");
}

function readSource(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function parse(rel, text = readSource(rel)) {
  const kind = rel.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  return ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, kind);
}

function lineOf(sourceFile, node) {
  return sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
}

const isTestFile = (rel) => /\.test\.tsx?$/.test(rel) || rel.includes("/__tests__/");

function readLedger(file) {
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    // A merge conflict lands here: either side is a valid start, since --write recomputes the counts from the code.
    console.error(`✖ ${toRel(file)} is not valid JSON: take either side of the conflict, then rerun with --write.`);
    process.exit(1);
  }
}

// `--move old=new` (repeatable) names a moved or renamed file, so --write carries its entry over instead of adding one.
function readMoves(argv = process.argv) {
  const moves = new Map();
  argv.forEach((arg, i) => {
    const value = arg === "--move" ? argv[i + 1] : arg.startsWith("--move=") ? arg.slice("--move=".length) : null;
    const [from, to] = value?.split("=") ?? [];
    if (from && to) moves.set(from, to);
  });
  return moves;
}

function writeLedger(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
}

module.exports = { ROOT, ts, listSourceFiles, toRel, readSource, parse, lineOf, isTestFile, readLedger, readMoves, writeLedger };
