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
  onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
    throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"));
  },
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
  // `forMac(tokens, macValues)`: the first argument names the tokens, the second only changes values.
  if (ts.isCallExpression(current) && current.expression.getText() === "forMac") return unwrap(current.arguments[0]);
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

// Every exported token and nested key, with its parent, from the sector files. A shorthand key (`{ compact, regular }`)
// is followed to its local const, so a group composed that way is checked key by key.
const checker = program.getTypeChecker();
const nodes = [];
const definitionAt = new Set();
for (const sourceFile of program.getSourceFiles()) {
  if (!isTokenDefinitionFile(sourceFile.fileName) || sourceFile.fileName === INDEX) continue;
  const collect = (initializer, trail, parent) => {
    const object = unwrap(initializer);
    if (!ts.isObjectLiteralExpression(object)) return;
    for (const property of object.properties) {
      let value;
      if (ts.isPropertyAssignment(property)) value = property.initializer;
      else if (ts.isShorthandPropertyAssignment(property)) {
        const declaration = checker.getShorthandAssignmentValueSymbol(property)?.valueDeclaration;
        if (!declaration || !ts.isVariableDeclaration(declaration) || declaration.getSourceFile() !== sourceFile) continue;
        definitionAt.add(`${sourceFile.fileName}:${declaration.name.getStart(sourceFile)}`);
        value = declaration.initializer;
      } else continue;
      const name = property.name.getText(sourceFile).replace(/["']/g, "");
      const node = { path: [...trail, name].join("."), at: [[sourceFile.fileName, property.name.getStart(sourceFile)]], parent };
      nodes.push(node);
      if (value) collect(value, [...trail, name], node);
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

// A definition seen through a second symbol (the index's shorthand property, a shorthand's local const) is still not a read.
for (const node of nodes) for (const [file, position] of node.at) definitionAt.add(`${file}:${position}`);
const nodeByPosition = new Map(nodes.flatMap((node) => node.at.map(([file, position]) => [`${file}:${position}`, node])));
// Tests and dev previews read tokens too, but a value only they read is still dead in the shipped app.
const isIgnoredReader = (file) => /\.test\.tsx?$/.test(file) || file.includes(`${path.sep}__tests__${path.sep}`) ||
  file.startsWith(path.join(ROOT, "src/components/dev") + path.sep);

// The type a value flows into keeps the token's own keys (a `return` typed `LayoutMetrics`), so its key reads are found.
function keepsTokenKeys(expression) {
  let outer = expression;
  while (ts.isParenthesizedExpression(outer.parent) || (ts.isConditionalExpression(outer.parent) && outer.parent.condition !== outer))
    outer = outer.parent;
  const type = checker.getContextualType(outer);
  if (!type) return ts.isReturnStatement(outer.parent) || (ts.isArrowFunction(outer.parent) && outer.parent.body === outer);
  if (checker.getIndexInfosOfType(type).length > 0 || type.getCallSignatures().length > 0) return false;
  const properties = checker.getPropertiesOfType(type);
  return properties.length > 0 &&
    properties.every((p) => (p.getDeclarations() ?? []).every((d) => isTokenDefinitionFile(d.getSourceFile().fileName)));
}

// How one reference reads the token: a key read (`.x` follows), an alias or a token-file spread whose own reads decide,
// or a whole value (passed, spread, indexed) that keeps every key under it.
function readKind(reference) {
  const sourceFile = program.getSourceFile(reference.fileName);
  if (sourceFile.text[reference.textSpan.start + reference.textSpan.length] === ".") return { kind: "key" };
  let expression = nodeAt(sourceFile, reference.textSpan.start);
  // An import binding and a `typeof` are not reads; the binding's own uses are in the same reference list.
  if (ts.isImportSpecifier(expression.parent) || ts.isExportSpecifier(expression.parent) || ts.findAncestor(expression, ts.isTypeQueryNode))
    return { kind: "binding" };
  while (ts.isPropertyAccessExpression(expression.parent) && expression.parent.name === expression) expression = expression.parent;
  const declaration = expression.parent;
  if (ts.isVariableDeclaration(declaration) && declaration.initializer === expression && ts.isIdentifier(declaration.name))
    return { kind: "alias", at: [[reference.fileName, declaration.name.getStart(sourceFile)]] };
  if (ts.isSpreadAssignment(declaration) && isTokenDefinitionFile(reference.fileName)) {
    const owner = ts.findAncestor(declaration.parent, (n) => ts.isVariableDeclaration(n) || ts.isPropertyAssignment(n));
    const node = owner && nodeByPosition.get(`${reference.fileName}:${owner.name.getStart(sourceFile)}`);
    const variable = owner && ts.isVariableDeclaration(owner) ? [[reference.fileName, owner.name.getStart(sourceFile)]] : [];
    return { kind: "alias", at: [...(node ? node.at : []), ...variable] };
  }
  return keepsTokenKeys(expression) ? { kind: "key" } : { kind: "whole" };
}

function references(file, position) {
  return (service.findReferences(file, position) ?? []).flatMap((group) =>
    group.references.filter((reference) => {
      const key = `${reference.fileName}:${reference.textSpan.start}`;
      return !reference.isDefinition && !definitionAt.has(key) && reference.fileName !== INDEX && !isIgnoredReader(reference.fileName);
    }),
  );
}

// direct = how many places read it outside its own definition; reads = how each of them reads it.
function usage(node) {
  if (node.usage === undefined) {
    const unique = new Map();
    for (const [file, position] of node.at)
      for (const reference of references(file, position)) unique.set(`${reference.fileName}:${reference.textSpan.start}`, reference);
    const reads = [...unique.values()].map(readKind).filter((read) => read.kind !== "binding");
    node.usage = { direct: reads.length, reads };
  }
  return node.usage;
}

// A group is read whole when a reference, or an alias's reference (followed through aliases of aliases), is.
function isReadWhole(reads, seen = new Set()) {
  return reads.some((read) => {
    if (read.kind === "whole") return true;
    if (read.kind !== "alias") return false;
    const fresh = read.at.filter(([file, position]) => !seen.has(`${file}:${position}`));
    for (const [file, position] of fresh) seen.add(`${file}:${position}`);
    return isReadWhole(fresh.flatMap(([file, position]) => references(file, position)).map(readKind), seen);
  });
}

function isLive(node) {
  if (node.isLive !== undefined) return node.isLive;
  let isLiveNode = usage(node).direct > 0;
  if (!isLiveNode) {
    for (let ancestor = node.parent; ancestor !== null; ancestor = ancestor.parent) {
      if (isReadWhole(usage(ancestor).reads)) {
        isLiveNode = true;
        break;
      }
    }
  }
  node.isLive = isLiveNode;
  return isLiveNode;
}

// Report only the outermost dead key: a dead group is one line, not one per value.
const unused = nodes.filter((node) => !isLive(node) && (node.parent === null || isLive(node.parent)));
for (const node of unused) console.error(`✖ Unused design token: ${node.path}`);
console.info(`${nodes.length} design tokens, ${unused.length} unused`);
if (unused.length > 0) process.exitCode = 1;
