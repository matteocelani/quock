// Loads src/lib/design/tokens.ts from a plain Node script, so the design scripts read the same values the app renders.
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

// `module.path` is this script's folder; the lint config knows CommonJS `module` but not `__dirname`.
const ROOT = path.resolve(module.path, "../..");

// tokens.ts imports colors through the `@/` alias, so it is transpiled and given a require that resolves that alias.
function loadTokensModule(file = path.join(ROOT, "src/lib/design/tokens.ts")) {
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

module.exports = { loadTokensModule };
