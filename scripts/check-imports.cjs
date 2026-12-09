// Import direction (ARCHITECTURE.md › The levels). After a fix, a move or a merge: `node scripts/check-imports.cjs --write`.
// The ledger holds today's known violations: a new one fails, a fixed one must leave the ledger, and --write never adds a
// key (a moved file is named with `--move old=new`).
const path = require("node:path");
const fs = require("node:fs");
const { ROOT, ts, listSourceFiles, parse, lineOf, readLedger, readMoves, writeLedger } = require("./guard-files.cjs");

const LEDGER = path.join(ROOT, "scripts/ledgers/imports.json");
const WRITE_COMMAND = "node scripts/check-imports.cjs --write";
const EXTENSIONS = ["", ".ts", ".tsx", ".ios.ts", ".ios.tsx", ".native.ts", ".native.tsx", "/index.ts", "/index.tsx"];
const VIEW_LEVELS = new Set(["app", "feature", "layout", "patterns", "ui"]);
const KIT_LEVELS = new Set(["layout", "patterns", "ui"]);
// Higher imports lower, never the reverse; modules and lib sit under every view level.
const VIEW_RANK = { app: 6, feature: 5, layout: 4, patterns: 3, ui: 2, tokens: 1 };
// Feature modules import only earlier ones (ARCHITECTURE.md › The levels); a new module gets a rank here first.
const MODULE_RANK = { auth: 1, models: 2, chat: 3, settings: 4 };

const FIX = {
  dev: "shipped code never imports src/components/dev/: mount the preview harness from a development-only entry.",
  "view-db":
    "views read and write through a hook or repository in src/modules/<feature>/; from lib/db take only row types (`import type`).",
  upward:
    "a level imports only the levels below it: pass the piece in as a prop or slot, or move the shared part down a level.",
  "kit-module": "layouts, patterns and atoms take data and callbacks as props: the feature screen calls the module hook.",
  "kit-store": "a store is app state: the feature screen reads it and passes the value down as a prop.",
  "module-ui": "modules never import components/: move the shared logic into src/lib/ or the module and return an intent.",
  "lib-module": "lib/ never imports modules/: move the piece into src/lib/, or have the module inject it.",
  "lib-ui": "lib/ never imports components/: move the shared logic into src/lib/.",
  "module-order":
    "modules import in one order, auth → models → chat → settings: move the shared piece into the earlier module or src/lib/ (a new module is ranked in MODULE_RANK).",
};

function levelOf(rel) {
  if (rel.startsWith("app/")) return "app";
  const component = rel.match(/^src\/components\/([^/]+)\//);
  if (component) {
    const folder = component[1];
    if (folder === "dev" || folder === "layout" || folder === "patterns" || folder === "ui") return folder;
    return "feature";
  }
  if (/^src\/lib\/(design|device|theme)\//.test(rel)) return "tokens";
  if (rel.startsWith("src/lib/")) return "lib";
  if (rel.startsWith("src/modules/")) return "modules";
  return "shared";
}

// A store accessor hands out the store itself (the window's shell and overlay stores, the toast queue), so it counts as one.
const STORE_ACCESSORS = new Set(["src/lib/contexts/WindowStoresContext.ts", "src/lib/hooks/useToast.ts"]);
const isStore = (rel) => /^src\/(lib|modules\/[^/]+)\/stores\//.test(rel) || STORE_ACCESSORS.has(rel);
const moduleOf = (rel) => rel.match(/^src\/modules\/([^/]+)\//)?.[1] ?? null;
const isDb = (rel) => /^src\/lib\/(db\/|contexts\/DbContext\.)/.test(rel);

function classify(edge) {
  const from = levelOf(edge.from);
  const to = levelOf(edge.to);
  if (from === "dev") return null;
  if (to === "dev") return edge.isDevOnly ? null : "dev";
  // The root layout wires infrastructure providers (the database, its account scope); views never read it.
  if (VIEW_LEVELS.has(from) && isDb(edge.to) && !edge.isTypeOnly && edge.from !== "app/_layout.tsx") return "view-db";
  if (from in VIEW_RANK && to in VIEW_RANK && VIEW_RANK[to] > VIEW_RANK[from]) return "upward";
  if (KIT_LEVELS.has(from) && to === "modules") return "kit-module";
  // A store's types (a queue item, a state shape) carry no state, so a kit file may name them.
  if (KIT_LEVELS.has(from) && isStore(edge.to) && !edge.isTypeOnly) return "kit-store";
  if (from === "modules" && to in VIEW_RANK && to !== "tokens") return "module-ui";
  if ((from === "lib" || from === "tokens") && to === "modules") return "lib-module";
  if ((from === "lib" || from === "tokens") && to in VIEW_RANK && to !== "tokens") return "lib-ui";
  const [fromModule, toModule] = [moduleOf(edge.from), moduleOf(edge.to)];
  if (fromModule && toModule && fromModule !== toModule && !(MODULE_RANK[toModule] < MODULE_RANK[fromModule])) return "module-order";
  return null;
}

function resolve(spec, fromRel) {
  let base;
  if (spec === "@/gotypes") return "codegen/gotypes.gen.ts";
  if (spec.startsWith("@/")) base = path.join(ROOT, "src", spec.slice(2));
  else if (spec.startsWith(".")) base = path.resolve(ROOT, path.dirname(fromRel), spec);
  else return null;
  const hit = EXTENSIONS.map((ext) => base + ext).find((p) => fs.existsSync(p) && fs.statSync(p).isFile());
  return path.relative(ROOT, hit || base).split(path.sep).join("/");
}

function isTypeOnlyClause(node) {
  if (ts.isImportDeclaration(node)) {
    const clause = node.importClause;
    if (!clause) return false;
    if (clause.isTypeOnly) return true;
    const named = clause.namedBindings;
    return !clause.name && !!named && ts.isNamedImports(named) && named.elements.length > 0 && named.elements.every((e) => e.isTypeOnly);
  }
  if (node.isTypeOnly) return true;
  const clause = node.exportClause;
  return !!clause && ts.isNamedExports(clause) && clause.elements.length > 0 && clause.elements.every((e) => e.isTypeOnly);
}

function collectEdges(rel) {
  const sourceFile = parse(rel);
  const edges = [];
  const add = (spec, node, isTypeOnly, isDevOnly = false) => {
    const to = resolve(spec, rel);
    if (to) edges.push({ from: rel, to, line: lineOf(sourceFile, node), isTypeOnly, isDevOnly });
  };
  // A require in the true branch of `__DEV__ ? … : …` is folded away by release builds, so it never ships.
  const isUnderDev = (node) => {
    for (let child = node, parent = node.parent; parent; child = parent, parent = parent.parent)
      if (ts.isConditionalExpression(parent) && parent.whenTrue === child && ts.isIdentifier(parent.condition) && parent.condition.text === "__DEV__")
        return true;
    return false;
  };
  const visit = (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier))
      add(node.moduleSpecifier.text, node, isTypeOnlyClause(node));
    else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal))
      add(node.argument.literal.text, node, true, isUnderDev(node));
    else if (ts.isCallExpression(node) && node.arguments.length > 0 && ts.isStringLiteralLike(node.arguments[0])) {
      const callee = node.expression;
      const isRequire = ts.isIdentifier(callee) && callee.text === "require";
      if (isRequire || callee.kind === ts.SyntaxKind.ImportKeyword) add(node.arguments[0].text, node, false, isRequire && isUnderDev(node));
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return edges;
}

function currentViolations() {
  const byKind = {};
  let edgeCount = 0;
  for (const rel of listSourceFiles()) {
    for (const edge of collectEdges(rel)) {
      edgeCount++;
      const kind = classify(edge);
      if (!kind) continue;
      const key = `${edge.from} -> ${edge.to}`;
      byKind[kind] ??= new Map();
      const lines = byKind[kind].get(key) ?? [];
      byKind[kind].set(key, [...lines, edge.line]);
    }
  }
  return { byKind, edgeCount };
}

function toLedger(byKind) {
  const ledger = {};
  for (const kind of Object.keys(FIX)) if (byKind[kind]?.size) ledger[kind] = [...byKind[kind].keys()].sort();
  return ledger;
}

function main() {
  const isWrite = process.argv.includes("--write");
  const { byKind, edgeCount } = currentViolations();
  const next = toLedger(byKind);
  const recorded = readLedger(LEDGER);
  const total = Object.values(next).reduce((sum, keys) => sum + keys.length, 0);
  const moves = readMoves();
  const renameKey = (key) => key.split(" -> ").map((rel) => moves.get(rel) ?? rel).join(" -> ");

  if (isWrite) {
    if (recorded) {
      // Compared key by key, so a fixed edge never pays for a new one; a moved file keeps its entry only through --move.
      const known = (kind) => new Set((recorded[kind] ?? []).map(renameKey));
      const added = Object.keys(next).flatMap((kind) => next[kind].filter((key) => !known(kind).has(key)).map((key) => [kind, key]));
      if (added.length) {
        for (const [kind, key] of added) console.error(`✖ ${key}  [${kind}] ${FIX[kind]}`);
        console.error("✖ refused: --write never adds an entry. Fix the imports above, or name a moved file with --move old=new.");
        process.exitCode = 1;
        return;
      }
    }
    writeLedger(LEDGER, next);
    console.info(`${recorded ? "updated" : "seeded"} ${path.relative(ROOT, LEDGER)}: ${total} known violations`);
    return;
  }

  if (!recorded) {
    console.error(`✖ ${path.relative(ROOT, LEDGER)} is missing: seed it with \`${WRITE_COMMAND}\`.`);
    process.exitCode = 1;
    return;
  }
  const errors = [];
  for (const kind of Object.keys(FIX)) {
    const known = new Set(recorded[kind] ?? []);
    for (const [key, lines] of byKind[kind] ?? []) {
      if (known.has(key)) continue;
      const [from, to] = key.split(" -> ");
      errors.push(`${from}:${lines.join(",")} imports ${to}  [${kind}] ${FIX[kind]}`);
    }
    const now = new Set(next[kind] ?? []);
    for (const key of known) if (!now.has(key)) errors.push(`${key} is fixed: lower the ledger with \`${WRITE_COMMAND}\`.`);
  }
  for (const e of errors) console.error(`✖ ${e}`);
  const ledgered = Object.values(recorded).reduce((sum, keys) => sum + keys.length, 0);
  console.info(`${edgeCount} imports, ${ledgered} known violations in the ledger, ${errors.length} errors`);
  if (errors.length) process.exitCode = 1;
}

main();
