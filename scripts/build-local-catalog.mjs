// Rebuilds local-catalog.json, the models "Get More Models" lists on Apple devices. Run by hand, never on a schedule:
// Ollama's terms ask for permission before automated access. `node scripts/build-local-catalog.mjs [--only name,name]`

import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import catalog from "./local-catalog.cjs";
import catalogSources from "./local-catalog-sources.cjs";

const { curatedBuilds, onlyModels, refreshFile } = catalog;
const {
  SourceError,
  buildFacts,
  isTensor,
  onlyGguf,
  sampleTensors,
  shortDigest,
  ternaryFacts,
} = catalogSources;

const ROOT = new URL("../", import.meta.url);
const FILE = fileURLToPath(
  new URL("src/modules/models/data/local-catalog.json", ROOT),
);
const CURATED = new URL("src/lib/onDevice/catalog.ts", ROOT);
const SITE = "https://ollama.com";
const REGISTRY = "https://registry.ollama.ai/v2/library";
const MANIFEST_TYPES =
  "application/vnd.ollama.manifest.list.v2+json, application/vnd.docker.distribution.manifest.v2+json";
const CLIENT = "quock-catalog-script";
// One request at a time with a pause between them: a hand-run refresh is in no hurry.
const PAUSE_MS = 400;
const TIMEOUT_MS = 30_000;
const PARTIAL_CONTENT = 206;
const HEADER_BYTES = 4096;
const HEADER_LENGTH_BYTES = 8;
// Enough of a GGUF for all its keys but the vocabulary, which comes last: TernaryBuild.metadataBytes.
const GGUF_BYTES = 256 * 1024;

let requests = 0;
async function get(url, headers = {}) {
  if (requests > 0) await sleep(PAUSE_MS);
  requests += 1;
  const response = await fetch(url, {
    headers: { "User-Agent": CLIENT, ...headers },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new SourceError(`${url}: HTTP ${response.status}`);
  return response;
}
const text = async (url, headers) => (await get(url, headers)).text();

async function startOf(url, count) {
  const response = await get(url, { Range: `bytes=0-${count - 1}` });
  if (response.status !== PARTIAL_CONTENT) {
    await response.body?.cancel();
    throw new SourceError(`${url}: the registry ignored the range`);
  }
  return Buffer.from(await response.arrayBuffer());
}

// The safetensors header alone, a few hundred bytes at the start of a file that can weigh gigabytes.
async function tensorHeader(url) {
  const bytes = await startOf(url, HEADER_BYTES);
  const length = Number(bytes.readBigUInt64LE(0));
  if (length > bytes.length - HEADER_LENGTH_BYTES)
    throw new SourceError(`${url}: header of ${length} bytes`);
  return JSON.parse(
    bytes
      .subarray(HEADER_LENGTH_BYTES, HEADER_LENGTH_BYTES + length)
      .toString(),
  );
}

// Several tags often name one build ("2b", "2b-mlx"), so each is read once a run.
const factsByDigest = new Map();
async function inspect(name, tag) {
  const base = `${REGISTRY}/${name}`;
  const raw = Buffer.from(
    await (
      await get(`${base}/manifests/${tag}`, { Accept: MANIFEST_TYPES })
    ).arrayBuffer(),
  );
  const digest = createHash("sha256").update(raw).digest("hex");
  let manifest = JSON.parse(raw.toString());
  let buildDigest = `sha256:${digest}`;
  if (manifest.manifests) {
    const child = manifest.manifests.find(
      (m) => m.runner === "mlx" || m.format === "safetensors",
    );
    if (!child) return null;
    buildDigest = child.digest;
    if (!factsByDigest.has(buildDigest))
      manifest = await (await get(`${base}/blobs/${child.digest}`)).json();
  }
  const known = factsByDigest.get(buildDigest);
  if (known) return { ...known, tag, h: shortDigest(digest) };
  const layers = manifest.layers ?? [];
  const gguf = onlyGguf(layers);
  if (gguf) {
    const start = await startOf(`${base}/blobs/${gguf.digest}`, GGUF_BYTES);
    const facts = ternaryFacts({ tag, digest, gguf, start });
    if (facts) factsByDigest.set(buildDigest, facts);
    return facts;
  }
  if (!layers.some(isTensor)) return null;
  const readJson = async (layer) =>
    layer ? (await get(`${base}/blobs/${layer.digest}`)).json() : null;
  const named = (file) => layers.find((l) => l.name === file);
  const headers = [];
  for (const { digest: blob } of sampleTensors(layers))
    headers.push(await tensorHeader(`${base}/blobs/${blob}`));
  const facts = buildFacts({
    tag,
    digest,
    layers,
    config: await readJson(named("config.json")),
    tokenizer: await readJson(named("tokenizer_config.json")),
    blob: await readJson(manifest.config),
    headers,
  });
  factsByDigest.set(buildDigest, facts);
  return facts;
}

try {
  const only = onlyModels(process.argv);
  const { next, reread } = await refreshFile(FILE, {
    sources: {
      sitemap: () => text(`${SITE}/sitemap.xml`),
      library: () => text(`${SITE}/library`),
      tags: (name) =>
        text(`${SITE}/library/${name}/tags`, { Accept: "application/json" }),
      inspect,
    },
    curated: curatedBuilds(await readFile(CURATED, "utf8")),
    today: new Date().toISOString().slice(0, 10),
    only,
    warn: (line) => console.warn(`WARN ${line}`),
  });
  console.info(
    `${Object.keys(next.models).length} models, ${reread} read again, ${requests} requests`,
  );
} catch (error) {
  console.error(
    `REFUSED ${error.message}\nThe last good file is unchanged. ${requests} requests.`,
  );
  process.exitCode = 1;
}
