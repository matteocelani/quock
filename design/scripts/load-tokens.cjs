// Loads the app's TypeScript token modules from plain Node scripts, so design reads the values the app renders.
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

// `module.path` is this script's folder; the lint config knows CommonJS `module` but not `__dirname`.
const ROOT = path.resolve(module.path, "../..");
const EXTENSIONS = [".ts", ".tsx", ".js", ".cjs", ".json"];

function resolveLocalModule(id, parentFile) {
  let base;
  if (id.startsWith("@/")) base = path.join(ROOT, "src", id.slice(2));
  else if (id.startsWith("."))
    base = path.resolve(path.dirname(parentFile), id);
  else return undefined;

  const candidates = [base];
  if (!path.extname(base)) {
    for (const extension of EXTENSIONS) candidates.push(`${base}${extension}`);
    for (const extension of EXTENSIONS)
      candidates.push(path.join(base, `index${extension}`));
  }
  return candidates.find(
    (candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile(),
  );
}

function loadTokensModule(
  file = path.join(ROOT, "src/lib/design/tokens/index.ts"),
) {
  const cache = new Map();

  function load(currentFile) {
    const resolved = path.resolve(currentFile);
    if (!/\.tsx?$/.test(resolved)) return require(resolved);
    if (cache.has(resolved)) return cache.get(resolved).exports;

    const { outputText } = ts.transpileModule(
      fs.readFileSync(resolved, "utf8"),
      {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          esModuleInterop: true,
        },
      },
    );
    const mod = new Module(resolved);
    mod.filename = resolved;
    mod.paths = Module._nodeModulePaths(path.dirname(resolved));
    cache.set(resolved, mod);
    mod.require = (id) => {
      const localFile = resolveLocalModule(id, resolved);
      if (!localFile && (id.startsWith("@/") || id.startsWith(".")))
        throw new Error(
          `Cannot find token module "${id}" imported by ${resolved}`,
        );
      return localFile ? load(localFile) : require(id);
    };
    try {
      mod._compile(outputText, resolved);
    } catch (error) {
      cache.delete(resolved);
      throw error;
    }
    return mod.exports;
  }

  return load(file);
}

module.exports = { loadTokensModule };
