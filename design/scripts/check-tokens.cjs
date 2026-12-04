// Fails on a design token nothing reads, so src/lib/design/tokens/ keeps only live values. Run `node design/scripts/check-tokens.cjs`.
// TypeScript's own reference finder follows aliases (`const CARD = componentLayout.composerCard`) and whole-object uses.
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

// `module.path` is this script's folder; the lint config knows CommonJS `module` but not `__dirname`.
const ROOT = path.resolve(module.path, "../..");
const TOKENS_DIR = path.join(ROOT, "src/lib/design/tokens");
const INDEX = path.join(TOKENS_DIR, "index.ts");

const config = ts.getParsedCommandLineOfConfigFile(path.join(ROOT, "tsconfig.json"), {}, {
  ...ts.sys,
  onUnRecoverableConfigFileDiagnostic: () => {},
});
const service = ts.createLanguageService({
  getScriptFileNames: () => config.fileNames,
  getScriptVersion: () => "0",
  getScriptSnapshot: (file) => (fs.existsSync(file) ? ts.ScriptSnapshot.fromString(fs.readFileSync(file, "utf8")) : undefined),
  getCurrentDirectory: () => ROOT,
  getCompilationSettings: () => config.options,
  getDefaultLibFileName: ts.getDefaultLibFilePath,
  fileExists: ts.sys.fileExists,
  readFile: ts.sys.readFile,
  readDirectory: ts.sys.readDirectory,
  directoryExists: ts.sys.directoryExists,
  getDirectories: ts.sys.getDirectories,
});
const program = service.getProgram();
const isTokenDefinitionFile = (file) => file.startsWith(TOKENS_DIR + path.sep);

function unwrap(node) {
  let current = node;
  while (ts.isAsExpression(current) || ts.isParenthesizedExpression(current) || ts.isSatisfiesExpression(current))
    current = current.expression;
  return current;
}

function nodeAt(sourceFile, position) {
  let found = sourceFile;
  const visit = (node) => {
    if (position >= node.getStart(sourceFile) && position < node.getEnd()) {
      found = node;
      ts.forEachChild(node, visit);
    }
  };
  visit(sourceFile);
  return found;
}

// index.ts composes the sector groups into `componentLayout`; app code reaches them through that property.
const composedPosition = new Map();
{
  const index = program.getSourceFile(INDEX);
  const visit = (node) => {
    if (ts.isShorthandPropertyAssignment(node)) composedPosition.set(node.name.text, node.name.getStart(index));
    ts.forEachChild(node, visit);
  };
  visit(index);
}

// Every exported token and nested key, with its parent, from the sector files.
const nodes = [];
for (const sourceFile of program.getSourceFiles()) {
  if (!isTokenDefinitionFile(sourceFile.fileName) || sourceFile.fileName === INDEX) continue;
  const collect = (initializer, trail, parent) => {
    const object = unwrap(initializer);
    if (!ts.isObjectLiteralExpression(object)) return;
    for (const property of object.properties) {
      if (!ts.isPropertyAssignment(property)) continue;
      const name = property.name.getText(sourceFile).replace(/["']/g, "");
      const node = { path: [...trail, name].join("."), at: [[sourceFile.fileName, property.name.getStart(sourceFile)]], parent };
      nodes.push(node);
      collect(property.initializer, [...trail, name], node);
    }
  };
  for (const statement of sourceFile.statements) {
    if (!ts.isVariableStatement(statement) || !statement.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (declaration.initializer === undefined) continue;
      const name = declaration.name.getText(sourceFile);
      const at = [[sourceFile.fileName, declaration.name.getStart(sourceFile)]];
      if (composedPosition.has(name)) at.push([INDEX, composedPosition.get(name)]);
      const node = { path: name, at, parent: null };
      nodes.push(node);
      collect(declaration.initializer, [name], node);
    }
  }
}

// A definition seen through a second symbol (the index's shorthand property) is still not a read.
const definitionAt = new Set(nodes.flatMap((node) => node.at.map(([file, position]) => `${file}:${position}`)));

// direct = read anywhere outside its own definition; whole = read as a value (passed, spread, indexed, aliased).
function usage(node, seen = new Set()) {
  if (node.usage !== undefined) return node.usage;
  let direct = 0;
  let whole = 0;
  for (const [file, position] of node.at) {
    for (const group of service.findReferences(file, position) ?? []) {
      for (const reference of group.references) {
        const key = `${reference.fileName}:${reference.textSpan.start}`;
        if (reference.isDefinition || seen.has(key) || definitionAt.has(key) || reference.fileName === INDEX) continue;
        seen.add(key);
        direct += 1;
        const sourceFile = program.getSourceFile(reference.fileName);
        if (sourceFile.text[reference.textSpan.start + reference.textSpan.length] === ".") continue;
        // An alias (`const CARD = componentLayout.composerCard`) is followed: its own reads decide.
        let expression = nodeAt(sourceFile, reference.textSpan.start);
        while (ts.isPropertyAccessExpression(expression.parent) && expression.parent.name === expression) expression = expression.parent;
        const declaration = expression.parent;
        if (ts.isVariableDeclaration(declaration) && declaration.initializer === expression && ts.isIdentifier(declaration.name)) {
          node.aliases ??= [];
          node.aliases.push([reference.fileName, declaration.name.getStart(sourceFile)]);
        } else whole += 1;
      }
    }
  }
  node.usage = { direct, whole };
  return node.usage;
}

// A key is live when it is read, or when an ancestor (or an alias of one) is read as a whole value.
function isReadWhole(node) {
  if (usage(node).whole > 0) return true;
  return (node.aliases ?? []).some(([file, position]) =>
    (service.findReferences(file, position) ?? []).some((group) =>
      group.references.some((reference) => {
        if (reference.isDefinition) return false;
        const text = program.getSourceFile(reference.fileName).text;
        return text[reference.textSpan.start + reference.textSpan.length] !== ".";
      }),
    ),
  );
}

function isLive(node) {
  if (node.live !== undefined) return node.live;
  let live = usage(node).direct > 0;
  if (!live) {
    for (let ancestor = node.parent; ancestor !== null; ancestor = ancestor.parent) {
      if (isReadWhole(ancestor)) {
        live = true;
        break;
      }
    }
  }
  node.live = live;
  return live;
}

// Report only the outermost dead key: a dead group is one line, not one per value.
const unused = nodes.filter((node) => !isLive(node) && (node.parent === null || isLive(node.parent)));
for (const node of unused) console.error(`✖ Unused design token: ${node.path}`);
console.info(`${nodes.length} design tokens, ${unused.length} unused`);
if (unused.length > 0) process.exitCode = 1;
