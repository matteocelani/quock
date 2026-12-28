// The refresh behind build-local-catalog.mjs: reads what moved, then refuses a result that looks damaged, so a source that
// changes shape never replaces the last good file.

const fs = require("node:fs");
const {
  SourceError,
  isCloudTag,
  isWantedTag,
  parseLibraryPage,
  parseSitemap,
  parseTags,
} = require("./local-catalog-sources.cjs");

const SCHEMA = 1;
const MIN_BUILD_BYTES = 1e6;
const MAX_BUILD_BYTES = 5e12;
const MIN_MODELS = 200;
const MAX_MODELS_LOST = 0.05;
const MAX_MODELS_ADDED = 0.25;
const MAX_BUILDS_LOST = 0.1;
const MAX_MODELS_FAILED = 0.02;
const MAX_BADGES_LOST = 0.2;
// Under this share the library page has lost its shape, and what it adds is left as it was.
const MIN_PAGE_COVERAGE = 0.5;
const REQUIRED_MODELS = ["qwen3.5", "gemma4", "llama3.2", "gemma3"];

const builds = (snapshot) =>
  Object.entries(snapshot.models).flatMap(([name, model]) =>
    (model.b ?? []).map((build) => ({ id: `${name}:${build.tag}`, ...build })),
  );

function buildErrors(build) {
  const errors = [];
  const isPart = (n) =>
    n === undefined || (Number.isInteger(n) && n > 0 && n <= build.d);
  // Left out where an old record never learned it.
  const isQuantization =
    build.q === undefined ||
    build.q === null ||
    (Array.isArray(build.q) &&
      build.q.length === 2 &&
      (build.q[0] === null || typeof build.q[0] === "string") &&
      (build.q[1] === null || Number.isInteger(build.q[1])));
  if (
    !Number.isInteger(build.d) ||
    build.d < MIN_BUILD_BYTES ||
    build.d > MAX_BUILD_BYTES
  )
    errors.push(`${build.id}: impossible size ${build.d}`);
  if (!isPart(build.fl) || !isPart(build.e) || !isPart(build.l))
    errors.push(`${build.id}: a part is larger than the build`);
  if (typeof build.a !== "string" || !Array.isArray(build.c))
    errors.push(`${build.id}: architecture or capabilities missing`);
  if (!isQuantization) errors.push(`${build.id}: quantization ${build.q}`);
  if (build.h !== undefined && !/^[0-9a-f]{16}$/.test(build.h))
    errors.push(`${build.id}: digest ${build.h}`);
  return errors;
}

function changeErrors(next, last) {
  const errors = [];
  const before = Object.keys(last.models);
  const after = Object.keys(next.models);
  const lost = before.filter((name) => !next.models[name]);
  const added = after.filter((name) => !last.models[name]);
  if (lost.length > before.length * MAX_MODELS_LOST)
    errors.push(`${lost.length} of ${before.length} models vanished`);
  if (added.length > before.length * MAX_MODELS_ADDED)
    errors.push(`${added.length} new models at once`);
  // A redrawn badge reads as "it chats" for every model at once.
  const badged = before.filter((name) => last.models[name].n);
  const unbadged = badged.filter(
    (name) => next.models[name] && !next.models[name].n,
  );
  if (unbadged.length > badged.length * MAX_BADGES_LOST)
    errors.push(`${unbadged.length} of ${badged.length} badges vanished`);
  const old = new Map(builds(last).map((b) => [b.id, b]));
  const now = builds(next);
  if (now.length < old.size * (1 - MAX_BUILDS_LOST))
    errors.push(`MLX builds fell from ${old.size} to ${now.length}`);
  for (const build of now) {
    const was = old.get(build.id);
    // A first record without its linear layers was counted another way, so its size is no witness.
    const isWitness = was?.h !== undefined && was.l !== undefined;
    if (isWitness && was.h === build.h && was.d !== build.d)
      errors.push(`${build.id}: same digest, different size`);
  }
  return errors;
}

// Every reason not to publish `next` over `last`; none means it is good.
function validate(next, last, curated) {
  if (next.schema !== SCHEMA) return [`schema is not ${SCHEMA}`];
  const errors = [];
  for (const [name, model] of Object.entries(next.models)) {
    if (!/^\d{4}-\d\d-\d\d$/.test(model.u ?? ""))
      errors.push(`${name}: no date`);
    if (!model.b && !model.cloud)
      errors.push(`${name}: neither local nor cloud`);
  }
  const all = builds(next);
  const ids = new Set(all.map((b) => b.id));
  if (ids.size !== all.length) errors.push("the same build twice");
  const count = Object.keys(next.models).length;
  if (count < MIN_MODELS) errors.push(`only ${count} models`);
  for (const name of REQUIRED_MODELS)
    if (!next.models[name]) errors.push(`${name} is gone`);
  for (const id of curated)
    if (!ids.has(id)) errors.push(`${id}, which the app offers, is gone`);
  return [...errors, ...all.flatMap(buildErrors), ...changeErrors(next, last)];
}

// The builds the app offers, read from the one list that decides it.
function curatedBuilds(catalogSource) {
  const list = /ON_DEVICE_CATALOG_APPLE = \[(.*?)\] as const/s.exec(
    catalogSource,
  )?.[1];
  const tags = [...(list ?? "").matchAll(/^\s*"([^"]+)"/gm)].map((m) => m[1]);
  if (tags.length === 0)
    throw new SourceError("ON_DEVICE_CATALOG_APPLE could not be read");
  return tags;
}

async function readModel(name, date, extras, sources) {
  const tags = parseTags(await sources.tags(name), name);
  const b = [];
  for (const tag of tags.filter(isWantedTag)) {
    const facts = await sources.inspect(name, tag);
    if (facts) b.push(facts);
  }
  return {
    u: date,
    ...extras,
    ...(tags.some(isCloudTag) ? { cloud: true } : {}),
    // Empty means Ollama has the model, but no build of it an Apple device can run.
    ...(tags.every(isCloudTag) ? {} : { b }),
  };
}

async function readExtras(sources, count, warn) {
  try {
    const extras = parseLibraryPage(await sources.library());
    if (extras.size >= count * MIN_PAGE_COVERAGE) return extras;
    warn(`library page gave ${extras.size} models: its old facts kept`);
  } catch (error) {
    warn(`library page: ${error.message}: its old facts kept`);
  }
  return new Map();
}

// Reads the models that are new, moved, or named in `only`; every other record is carried over.
async function refresh({ last, sources, curated, today, only = [], warn }) {
  const site = parseSitemap(await sources.sitemap());
  const unknown = only.filter((name) => !site.has(name));
  if (unknown.length > 0)
    throw new SourceError(`not in the library: ${unknown.join(", ")}`);
  const pageExtras = await readExtras(sources, site.size, warn);
  const models = {};
  const failed = [];
  let reread = 0;
  for (const name of [...site.keys()].sort()) {
    const date = site.get(name);
    const old = last.models[name];
    const page = pageExtras.get(name);
    // The page leaves the badge out of a model that chats, so once it lists the model its silence clears an old one.
    const extras = {
      ...(old?.p !== undefined ? { p: old.p } : {}),
      ...(old?.n !== undefined && !page ? { n: old.n } : {}),
      ...page,
    };
    const isStale =
      only.length > 0 ? only.includes(name) : !old || old.u !== date;
    if (!isStale) {
      if (old) {
        // Same key order as a fresh read, so an unchanged model keeps its line.
        const { u, p: _p, n: _n, ...rest } = old;
        models[name] = { u, ...extras, ...rest };
      }
      continue;
    }
    reread += 1;
    try {
      models[name] = await readModel(name, date, extras, sources);
    } catch (error) {
      const outcome = old ? "old record kept" : "new model left out";
      failed.push(`${outcome}, ${name}: ${error.message}`);
      if (old) models[name] = old;
    }
  }
  // A model asked for by name is the whole point of the run.
  const allowed =
    only.length > 0 ? 0 : Math.max(1, site.size * MAX_MODELS_FAILED);
  if (failed.length > allowed)
    throw new SourceError(
      `${failed.length} models could not be read, first ${failed[0]}`,
    );
  failed.forEach((line) => warn(line));
  const next = { schema: SCHEMA, generatedAt: today, models };
  const errors = validate(next, last, curated);
  if (errors.length > 0)
    throw new SourceError(
      `${errors.length} problems: ${errors.slice(0, 3).join(" | ")}`,
    );
  return { next, reread };
}

// One model a line, so a refresh reads as a diff of the models that changed.
function serialize({ schema, generatedAt, models }) {
  const rows = Object.entries(models).map(
    ([name, model]) => `${JSON.stringify(name)}:${JSON.stringify(model)}`,
  );
  return `{"schema":${schema},"generatedAt":"${generatedAt}","models":{\n${rows.join(",\n")}\n}}\n`;
}

// Written beside the file and renamed over it only once everything passed: a refusal leaves the old bytes alone.
async function refreshFile(file, options) {
  const last = JSON.parse(fs.readFileSync(file, "utf8"));
  const result = await refresh({ ...options, last });
  fs.writeFileSync(`${file}.tmp`, serialize(result.next));
  fs.renameSync(`${file}.tmp`, file);
  return result;
}

// The models `--only` names, or none without it. Any other argument is a mistake, never a wish to read every model.
function onlyModels(argv) {
  const [flag, value = "", ...rest] = argv.slice(2);
  if (flag === undefined) return [];
  const names = value.split(",").filter(Boolean);
  if (flag !== "--only" || names.length === 0 || rest.length > 0)
    throw new SourceError("the one option is --only name,name");
  return names;
}

module.exports = { curatedBuilds, onlyModels, refreshFile, serialize };
