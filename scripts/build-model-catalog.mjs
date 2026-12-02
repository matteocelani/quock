// Rebuilds src/modules/models/data/catalog.json from the public ollama.com pages (no account, no API key).
// Run: node scripts/build-model-catalog.mjs   (then review the diff and commit). Needs Node 18+ for fetch.
//
// Sources: the cloud search page (description, context window, usage tier, in ollama.com's own Popular order) and the
// library page (pulls, sizes, the on-device families). The plain-words copy the app shows comes from
// scripts/model-copy.json: written by hand, because ollama.com's own text is marketing prose. A model without copy
// falls back to the first sentence of ollama.com's description and is listed on stderr.

import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const ROOT = new URL("../", import.meta.url);
const OUT = fileURLToPath(new URL("src/modules/models/data/catalog.json", ROOT));
const COPY = new URL("scripts/model-copy.json", ROOT);
const PROVIDERS = new URL("src/modules/models/data/providers.json", ROOT);
const BASE = "https://ollama.com";
const CLIENT = "quock-catalog-script";
// Families the on-device engine can run (src/lib/onDevice/catalog.ts); a test keeps this list and that one aligned.
const LOCAL_FAMILIES = ["qwen3.5", "gemma4"];
const USAGE_TIERS = { Low: 1, Medium: 2, High: 3, "Extra High": 4 };

async function get(path, headers = {}) {
  const response = await fetch(`${BASE}${path}`, { headers: { "User-Agent": CLIENT, ...headers } });
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.text();
}

function items(html) {
  return html.split(/<li\s/).slice(1);
}

function parseCount(text) {
  const match = /^([\d.]+)([KMB]?)$/.exec(text.trim());
  if (!match) return null;
  const scale = { "": 1, K: 1e3, M: 1e6, B: 1e9 }[match[2]];
  return Math.round(Number(match[1]) * scale);
}

// "1M" is 1,048,576 tokens and "256K" 262,144; the page's own label is kept too, so the app prints what ollama.com does.
function parseContext(label) {
  const match = /^(\d+)([KM])$/.exec(label);
  if (!match) return null;
  return Number(match[1]) * (match[2] === "M" ? 1024 * 1024 : 1024);
}

function parseCloud(html) {
  return items(html).flatMap((block) => {
    const name = /href="\/library\/([^"]+)"/.exec(block)?.[1];
    if (!name) return [];
    const description = /<p class="mt-1[^>]*>([^<]*)<\/p>/.exec(block)?.[1]?.trim() ?? "";
    const tier = /title="([A-Za-z ]+) usage"/.exec(block)?.[1];
    const context = /title="Context window".*?<span >([^<]+)<\/span>/s.exec(block)?.[1];
    return [
      {
        name,
        description,
        usage: tier ? (USAGE_TIERS[tier] ?? null) : null,
        contextLabel: context ?? null,
      },
    ];
  });
}

function parseLibrary(html) {
  return items(html).flatMap((block) => {
    const name = /href="\/library\/([^"]+)"/.exec(block)?.[1];
    if (!name) return [];
    const pulls = /<span >([\d.]+[KMB]?)<\/span>\s*<span class="hidden sm:flex">&nbsp;Pulls/.exec(block)?.[1];
    return [
      {
        name,
        description: /text-md">([^<]*)<\/p>/.exec(block)?.[1]?.trim() ?? "",
        pulls: pulls ? parseCount(pulls) : null,
        sizes: [...block.matchAll(/bg-\[#ddf4ff\][^>]*>([^<]+)</g)].map((m) => m[1].trim()),
      },
    ];
  });
}

// Page 1 is the plain URL; the next pages are the htmx fragments the site loads while scrolling.
async function fetchCloud() {
  const all = parseCloud(await get("/search?c=cloud"));
  for (let page = 2; page < 20; page += 1) {
    const rows = parseCloud(await get(`/search?c=cloud&page=${page}`, { "HX-Request": "true" }));
    if (rows.length === 0) break;
    all.push(...rows);
  }
  return all;
}

function decode(text) {
  return text
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"');
}

function firstSentence(raw) {
  const text = decode(raw);
  const sentence = text.split(/(?<=[.!?])\s/)[0] ?? text;
  return sentence.length > 80 ? `${sentence.slice(0, 77).trimEnd()}…` : sentence;
}

function providerOf(name, providers) {
  const lower = name.toLowerCase();
  const found = providers.find((p) =>
    p.prefixes.some((prefix) => lower === prefix || new RegExp(`^${prefix}[-\\d._:]`).test(lower)),
  );
  return found?.id ?? null;
}

const { providers } = JSON.parse(await readFile(PROVIDERS, "utf8"));
const copy = JSON.parse(await readFile(COPY, "utf8"));
const [cloud, library] = await Promise.all([fetchCloud(), get("/library?sort=popular").then(parseLibrary)]);
const libraryByName = new Map(library.map((m) => [m.name, m]));

const models = {};
const missing = [];
function add(name, source, extra) {
  const lib = libraryByName.get(name);
  const text = copy[name];
  if (!text) missing.push(name);
  // Copy keyed "name:tag" belongs to that one tag (a size or a dated build) and overrides the model's own line.
  const variants = Object.fromEntries(
    Object.entries(copy)
      .filter(([key]) => key.startsWith(`${name}:`))
      .map(([key, value]) => [key.slice(name.length + 1), value.summary]),
  );
  models[name] = {
    provider: providerOf(name, providers),
    summary: text?.summary ?? firstSentence(source.description),
    description: text?.description ?? firstSentence(source.description),
    ...(text?.localSummary ? { localSummary: text.localSummary } : {}),
    ...(Object.keys(variants).length > 0 ? { variants } : {}),
    usage: extra.usage ?? null,
    context: extra.contextLabel ? parseContext(extra.contextLabel) : null,
    contextLabel: extra.contextLabel ?? null,
    pulls: lib?.pulls ?? null,
    popularRank: extra.popularRank ?? null,
    sizes: lib?.sizes ?? [],
    isCloud: extra.isCloud,
    isLocal: extra.isLocal ?? false,
  };
}
cloud.forEach((m, index) => add(m.name, m, { ...m, popularRank: index, isCloud: true, isLocal: LOCAL_FAMILIES.includes(m.name) }));
for (const name of LOCAL_FAMILIES) {
  const lib = libraryByName.get(name);
  if (!lib) throw new Error(`${name} is not in the Ollama library any more`);
  if (!models[name]) add(name, lib, { isCloud: false, isLocal: true });
}

const catalog = {
  source: "ollama.com/search?c=cloud and ollama.com/library?sort=popular",
  generatedAt: new Date().toISOString().slice(0, 10),
  models: Object.fromEntries(Object.entries(models).sort(([a], [b]) => a.localeCompare(b))),
};
await writeFile(OUT, `${JSON.stringify(catalog, null, 2)}\n`);
console.log(`${Object.keys(models).length} models written to ${OUT}`);
if (missing.length > 0) console.error(`No hand-written copy for: ${missing.join(", ")}`);
