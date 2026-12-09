// Hand-written patterns counted per file (ARCHITECTURE.md › Guards). After a fix, a move or a merge: `node scripts/check-ledger.cjs --write`.
// A count may only fall: a rise fails, a fall must be written down, and --write refuses a rule whose total rises.
const path = require("node:path");
const fs = require("node:fs");
const { ROOT, ts, listSourceFiles, readSource, parse, lineOf, isTestFile, readLedger, writeLedger } = require("./guard-files.cjs");

const LEDGER = path.join(ROOT, "scripts/ledgers/patterns.json");
const WRITE_COMMAND = "node scripts/check-ledger.cjs --write";
const MAX_LINES = 300;
const DEVICE_DIR = "src/lib/device";

const isDev = (rel) => rel.startsWith("src/components/dev/");
// Any component folder that is not a shared level is feature UI, so a new feature folder is covered on day one.
const isFeatureUi = (rel) => rel.startsWith("app/") || /^src\/components\/(?!(ui|layout|patterns|dev)\/)[^/]+\//.test(rel);
const isComponent = (rel) => rel.startsWith("app/") || rel.startsWith("src/components/");
const isUi = (rel) => rel.startsWith("src/components/ui/");
const ownsDevice = (rel) => rel.startsWith(`${DEVICE_DIR}/`) || rel.startsWith("src/components/layout/");

const RULES = {
  "text-font-sans": {
    what: '`<Text className="font-sans …">`',
    fix: "use `<Text>` / `<Heading>` / `<Label>` from src/components/ui/, which own the type ramp.",
    applies: isFeatureUi,
  },
  "text-type-class": {
    what: "type class (ink, family, weight, size, leading, tracking) in a `<Text>` / `<Heading>` className",
    fix: "pass `tone`, `variant`, `weight` or `isMonospaced` instead: the atom's own classes outrank a caller's in NativeWind's order.",
    applies: () => true,
  },
  "rn-primitive": {
    what: "react-native `Text` / `Pressable` / `TouchableOpacity` import",
    fix: "import `Text` and `Pressable` from src/components/ui/; only atoms touch the react-native primitives.",
    applies: (rel) => !isUi(rel),
  },
  "row-gap": {
    what: "`flex-row` View with a gap",
    fix: "use `<HStack gap>` / `<Stack gap>` from src/components/ui/ instead of a hand-written flex-row + gap.",
    applies: isFeatureUi,
  },
  "style-number": {
    what: "numeric literal in `style={{…}}`",
    fix: "move the value to a token or a class; inline style carries only animated or measured values (AGENTS.md › Styling).",
    applies: isComponent,
  },
  "device-read": {
    what: "`useWindowDimensions` / `useSafeAreaInsets` / `Platform.` read",
    fix: "read the device from `useDevice()` / `useLayoutMetrics()` in src/lib/device/, or let a layout own the insets.",
    applies: (rel) => !ownsDevice(rel),
  },
  modal: {
    what: "`<Modal>`",
    fix: "present it through `Presenter` (src/components/layout/Presenter.tsx), the one native window, as Sheet and MenuLayer do.",
    applies: (rel) => rel !== "src/components/layout/Presenter.tsx",
  },
  "file-lines": {
    what: `lines (over ${MAX_LINES})`,
    fix: "split the file on a clean logical seam (AGENTS.md › Components & React).",
    applies: () => true,
  },
  "label-ink": {
    what: "`label` (#000) as an ink",
    fix: "primary text is `text-foreground` / `colors.foreground` (the design's --q-label), or a `<Text>` tone.",
    applies: isComponent,
  },
  "device-name": {
    what: 'string naming "iPhone"',
    fix: "name the device with `deviceNoun()` from src/lib/device/, so iPad and Mac read right.",
    applies: (rel) => !rel.startsWith(`${DEVICE_DIR}/`),
  },
};

const RN_PRIMITIVES = new Set(["Text", "Pressable", "TouchableOpacity"]);
const TEXT_TAGS = new Set(["Text", "Animated.Text"]);
const VIEW_TAGS = new Set(["View", "Animated.View"]);
const DEVICE_HOOKS = new Set(["useWindowDimensions", "useSafeAreaInsets"]);

function attributeText(attributes, name) {
  const attribute = attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText() === name);
  if (!attribute || !attribute.initializer) return null;
  return ts.isStringLiteral(attribute.initializer) ? attribute.initializer.text : attribute.initializer.getText();
}

function styleObject(attributes) {
  const attribute = attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText() === "style");
  const expression = attribute?.initializer && ts.isJsxExpression(attribute.initializer) ? attribute.initializer.expression : null;
  return expression && ts.isObjectLiteralExpression(expression) ? expression : null;
}

function countNumbers(node) {
  let count = 0;
  const visit = (n) => {
    if (ts.isNumericLiteral(n) && Number(n.text) !== 0) count++;
    ts.forEachChild(n, visit);
  };
  visit(node);
  return count;
}

// The atoms take layout classes only; text-align is layout, every other `text-`, `font-`, `leading-` or `tracking-` is type.
const TYPE_CLASS =
  /^(text-(?!(left|center|right|justify|start|end)$)|font-|leading-|tracking-)/;
const ATOM_TEXT_MODULES = new Set([
  "@/components/ui/Text",
  "@/components/ui/Heading",
]);

function classTokens(initializer) {
  const tokens = [];
  const visit = (n) => {
    if (
      ts.isStringLiteral(n) ||
      ts.isNoSubstitutionTemplateLiteral(n) ||
      ts.isTemplateHead(n) ||
      ts.isTemplateMiddle(n) ||
      ts.isTemplateTail(n)
    )
      tokens.push(...n.text.split(/\s+/).filter(Boolean));
    ts.forEachChild(n, visit);
  };
  visit(initializer);
  return tokens.map((t) => t.replace(/^([\w-]+:)*!?/, ""));
}

const hasClass = (text, pattern) => new RegExp(`(^|[\\s"'\`])${pattern}($|[\\s"'\`])`).test(text);

function scan(rel) {
  const text = readSource(rel);
  const sourceFile = parse(rel, text);
  const hits = {};
  const atomTextTags = new Set();
  const hit = (rule, node) => {
    if (!RULES[rule].applies(rel)) return;
    (hits[rule] ??= []).push(lineOf(sourceFile, node));
  };
  const visit = (node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text === "react-native") {
      const named = node.importClause?.namedBindings;
      if (named && ts.isNamedImports(named))
        for (const element of named.elements) if (RN_PRIMITIVES.has((element.propertyName ?? element.name).text)) hit("rn-primitive", element);
    }
    if (
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier) &&
      ATOM_TEXT_MODULES.has(node.moduleSpecifier.text)
    ) {
      const named = node.importClause?.namedBindings;
      if (named && ts.isNamedImports(named))
        for (const element of named.elements)
          if (
            ["Text", "Heading"].includes(
              (element.propertyName ?? element.name).text,
            )
          )
            atomTextTags.add(element.name.text);
    }
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText();
      const className = attributeText(node.attributes, "className") ?? "";
      if (TEXT_TAGS.has(tag) && className.includes("font-sans")) hit("text-font-sans", node);
      if (atomTextTags.has(tag)) {
        const attribute = node.attributes.properties.find(
          (p) => ts.isJsxAttribute(p) && p.name.getText() === "className",
        );
        if (
          attribute?.initializer &&
          classTokens(attribute.initializer).some((t) => TYPE_CLASS.test(t))
        )
          hit("text-type-class", node);
      }
      if (VIEW_TAGS.has(tag) && hasClass(className, "flex-row")) {
        const style = attributeText(node.attributes, "style") ?? "";
        if (/\b(gap|rowGap|columnGap)\b/.test(style) || hasClass(className, "gap(-[xy])?-[\\w.]+")) hit("row-gap", node);
      }
      if (tag === "Modal") hit("modal", node);
      const style = styleObject(node.attributes);
      if (style) for (let i = countNumbers(style); i > 0; i--) hit("style-number", style);
    }
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && DEVICE_HOOKS.has(node.expression.text)) hit("device-read", node);
    if (ts.isPropertyAccessExpression(node) && node.name.text === "label" && /(^|\.)colors$/.test(node.expression.getText())) hit("label-ink", node);
    if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && hasClass(node.text, "(text|bg|border)-label")) hit("label-ink", node);
    if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "Platform")
      hit("device-read", node);
    const isString = ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) || ts.isTemplateTail(node) || ts.isJsxText(node);
    if (isString && /iPhone/.test(node.text)) {
      const parent = node.parent;
      const isModulePath = ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent) || ts.isLiteralTypeNode(parent);
      if (!isModulePath) hit("device-name", node);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  const lines = text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
  return { hits, lines };
}

function currentCounts() {
  const counts = Object.fromEntries(Object.keys(RULES).map((rule) => [rule, {}]));
  const lines = Object.fromEntries(Object.keys(RULES).map((rule) => [rule, {}]));
  for (const rel of listSourceFiles()) {
    if (isDev(rel) || isTestFile(rel)) continue;
    const result = scan(rel);
    for (const [rule, at] of Object.entries(result.hits)) {
      counts[rule][rel] = at.length;
      lines[rule][rel] = at;
    }
    if (result.lines > MAX_LINES) counts["file-lines"][rel] = result.lines;
  }
  return { counts, lines };
}

const sum = (byFile) => Object.values(byFile ?? {}).reduce((a, b) => a + b, 0);
const summarize = (counts) =>
  Object.keys(RULES)
    .map((rule) => (rule === "file-lines" ? `${Object.keys(counts[rule]).length} files over ${MAX_LINES} lines` : `${rule} ${sum(counts[rule])}`))
    .join(", ");

function deviceTableRows() {
  const design = fs.readFileSync(path.join(ROOT, "DESIGN.md"), "utf8").split("\n");
  const start = design.findIndex((line) => /^## Devices\s*$/.test(line));
  if (start < 0) return [];
  const rows = [];
  for (const line of design.slice(start + 1)) {
    if (line.startsWith("## ")) break;
    if (!line.startsWith("|")) {
      if (rows.length) break;
      continue;
    }
    rows.push(line.split("|")[1].trim().replace(/[*`]/g, ""));
  }
  // Drop the header and the |---| separator.
  return rows.slice(2);
}

function stringsIn(rel) {
  const found = new Set();
  const visit = (node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) found.add(node.text.trim());
    ts.forEachChild(node, visit);
  };
  visit(parse(rel));
  return found;
}

// A row is covered by a test string equal to its DESIGN.md name, or starting with it ("Mac window", "iPad mini: portrait").
function checkDeviceCases(errors) {
  if (!fs.existsSync(path.join(ROOT, DEVICE_DIR))) {
    console.info(`notice: ${DEVICE_DIR}/ does not exist yet, so the DESIGN.md › Devices coverage check is skipped.`);
    return;
  }
  const tests = listSourceFiles().filter((rel) => rel.startsWith(`${DEVICE_DIR}/`) && isTestFile(rel));
  const strings = [...new Set(tests.flatMap((rel) => [...stringsIn(rel)]))];
  for (const device of deviceTableRows()) {
    const isCovered = strings.some((s) => s === device || [" ", ":", ","].some((sep) => s.startsWith(device + sep)));
    if (!isCovered)
      errors.push(`DESIGN.md › Devices row ${JSON.stringify(device)} has no case in ${DEVICE_DIR}/*.test.ts: add a resolveLayout case named ${JSON.stringify(device)}.`);
  }
}

function main() {
  const isWrite = process.argv.includes("--write");
  const { counts, lines } = currentCounts();
  const recorded = readLedger(LEDGER);
  const next = Object.fromEntries(
    Object.entries(counts).map(([rule, byFile]) => [rule, Object.fromEntries(Object.entries(byFile).sort(([a], [b]) => a.localeCompare(b)))]),
  );

  if (isWrite) {
    if (recorded) {
      // A file move renames an entry, so --write compares totals per rule; the check still names every file that rose.
      const grown = Object.keys(RULES).filter((rule) => sum(next[rule]) > sum(recorded[rule]));
      if (grown.length) {
        for (const rule of grown)
          for (const [rel, n] of Object.entries(next[rule]))
            if (n > (recorded[rule]?.[rel] ?? 0)) console.error(`✖ ${rel}: ${n} ${RULES[rule].what}, ledger ${recorded[rule]?.[rel] ?? 0}; ${RULES[rule].fix}`);
        console.error(`✖ refused: the ledger only goes down (${grown.join(", ")} would rise). Fix the files above.`);
        process.exitCode = 1;
        return;
      }
    }
    writeLedger(LEDGER, next);
    console.info(`${recorded ? "updated" : "seeded"} ${path.relative(ROOT, LEDGER)}: ${summarize(next)}`);
    return;
  }

  const errors = [];
  if (!recorded) errors.push(`${path.relative(ROOT, LEDGER)} is missing: seed it with \`${WRITE_COMMAND}\`.`);
  else {
    for (const [rule, { what, fix }] of Object.entries(RULES)) {
      const files = new Set([...Object.keys(next[rule]), ...Object.keys(recorded[rule] ?? {})]);
      for (const rel of [...files].sort()) {
        const now = next[rule][rel] ?? 0;
        const was = recorded[rule]?.[rel] ?? 0;
        const where = lines[rule][rel] ? `:${lines[rule][rel].join(",")}` : "";
        if (now > was) errors.push(`${rel}${where}: ${now} ${what}, ledger ${was}; ${fix}`);
        else if (now < was) errors.push(`${rel}: ${rule} fell from ${was} to ${now}: lower the ledger with \`${WRITE_COMMAND}\`.`);
      }
    }
  }
  checkDeviceCases(errors);
  for (const e of errors) console.error(`✖ ${e}`);
  console.info(`${summarize(next)}; ${errors.length} errors`);
  if (errors.length) process.exitCode = 1;
}

main();
