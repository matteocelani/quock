// Reads Ollama's answers for build-local-catalog.mjs, with no network of its own: each parser throws on a shape it does
// not know, and a build becomes facts the app can judge.

const DIGEST_CHARS = 16;

const TENSOR = "application/vnd.ollama.image.tensor";
const GGUF = "application/vnd.ollama.image.model";
// The one kind of GGUF the engine repacks for MLX at install (TernaryBuild.swift), by the key only that kind carries.
const TERNARY_KEY = "prism.hadamard.version";
const TERNARY_ARCHITECTURE = "prism_hadamard_qwen35";
const TERNARY_FORMAT = ["affine", 128];
// A block of 64 weights, and the number before every value that says its type.
const TERNARY_BLOCK_BYTES = 18;
const TERNARY_BLOCK_WEIGHTS = 64;
const GGUF_TYPE_BYTES = 4;
// The engine never downloads these: OllamaRegistry.skippedTensorPrefixes.
const SKIPPED_PREFIXES = [
  "model.visual.",
  "visual.",
  "vision_tower.",
  "model.vision_tower.",
  "model.audio_tower.",
  "audio_tower.",
  "model.embed_vision.",
  "model.embed_audio.",
  "draft.",
];
// What the engine leaves uncompressed at install: BodyQuantizer.skippedFragments.
const NOT_LINEAR = [
  "norm",
  "embed_tokens",
  "conv1d",
  "A_log",
  "dt_bias",
  "visual",
  "vision",
];
const FLASH_TABLE = "embed_tokens_per_layer.weight";
const EMBEDDING = "embed_tokens.weight";
const HEADER_SLACK = 64;

class SourceError extends Error {}

const shortDigest = (digest) => digest.slice(0, DIGEST_CHARS);

function parseSitemap(xml) {
  if (!/<urlset[^>]*sitemaps\.org/.test(xml))
    throw new SourceError("sitemap.xml is not a sitemap");
  const dates = new Map();
  for (const [, entry] of xml.matchAll(/<url>(.*?)<\/url>/gs)) {
    const name =
      /<loc>https:\/\/ollama\.com\/library\/([a-z0-9][a-z0-9._-]*)<\/loc>/.exec(
        entry,
      )?.[1];
    if (name)
      dates.set(name, /<lastmod>(\d{4}-\d\d-\d\d)/.exec(entry)?.[1] ?? null);
  }
  if (dates.size === 0)
    throw new SourceError("sitemap.xml lists no library models");
  return dates;
}

function parseTags(text, name) {
  let answer;
  try {
    answer = JSON.parse(text);
  } catch (error) {
    throw new SourceError(`${name}/tags is not JSON`, { cause: error });
  }
  const tags = answer?.tags;
  const isTag = (tag) => typeof tag === "string" && /^\w[\w.-]*$/.test(tag);
  if (!Array.isArray(tags) || tags.length === 0 || !tags.every(isTag))
    throw new SourceError(`${name}/tags has an unexpected shape`);
  return tags;
}

// Pulls, and which models are for embeddings or decisions: a GGUF build does not say that it cannot chat. This page
// never decides which models exist, so a redesign costs nothing but these two.
function parseLibraryPage(html) {
  const extras = new Map();
  for (const block of html.split(/<li\s/).slice(1)) {
    const name = /href="\/library\/([^"/:?#]+)"/.exec(block)?.[1];
    if (!name) continue;
    const pulls =
      /<span >([\d.]+)([KMB]?)<\/span>\s*<span class="hidden sm:flex">&nbsp;Pulls/.exec(
        block,
      );
    extras.set(name, {
      ...(pulls
        ? {
            p: Math.round(
              Number(pulls[1]) * { "": 1, K: 1e3, M: 1e6, B: 1e9 }[pulls[2]],
            ),
          }
        : {}),
      ...(/>(embedding|decision)<\/span>/.test(block) ? { n: true } : {}),
    });
  }
  return extras;
}

const isCloudTag = (tag) => tag.includes("cloud");
// A quantization in a GGUF tag ("7b-q4_K_M") is one more file of a build whose plain tag is read anyway.
const isWantedTag = (tag) =>
  !isCloudTag(tag) &&
  (/mlx|mxfp|nvfp|int4|int8/.test(tag) || !/-q\d|fp16$|bf16$/.test(tag));

const isTensor = (layer) => layer.mediaType === TENSOR;
const isNeeded = (layer) =>
  isTensor(layer) && !SKIPPED_PREFIXES.some((p) => layer.name.startsWith(p));
const isLinear = (name) =>
  name.endsWith(".weight") && !NOT_LINEAR.some((part) => name.includes(part));

const isEmbedding = (name) => name.endsWith(EMBEDDING);

// One tensor of each kind that can be quantized (same name but for the layer number, same size but for the digits in
// the header): a build can leave some kinds in full precision, so one tensor cannot speak for all.
function sampleTensors(layers) {
  const samples = [];
  for (const layer of layers.filter(isNeeded)) {
    if (!isLinear(layer.name) && !isEmbedding(layer.name)) continue;
    const kind = layer.name.replace(/\d+/g, "#");
    const isKnown = samples.some(
      (s) =>
        s.kind === kind && Math.abs(s.layer.size - layer.size) <= HEADER_SLACK,
    );
    if (!isKnown) samples.push({ kind, layer });
  }
  return samples.map((s) => s.layer);
}

// Type, group size and any extra scale of the quantized weights in one tensor file; none in a full-precision one.
function weightFormats(header) {
  const meta = header.__metadata__ ?? {};
  return Object.keys(header)
    .filter((key) => key.endsWith(".weight"))
    .flatMap((key) => {
      const scale =
        header[`${key}.scale`] ?? header[key.replace(/weight$/, "scales")];
      if (!scale && header[key].dtype !== "U32") return [];
      const type = meta.quant_type?.toLowerCase() ?? null;
      const bits = Number(meta.bits) || Number(type?.replace(/^\D+/, ""));
      // An integer build that leaves its group size out still gives it: packed 32-bit words per scale fix it.
      const packed =
        /^(affine|q|int)/.test(type ?? "") && scale && bits > 0
          ? (header[key].shape.at(-1) * 32) / scale.shape.at(-1) / bits
          : null;
      return [
        {
          name: key,
          q: [type, Number(meta.group_size) || packed || null],
          hasGlobalScale: header[`${key}.global_scale`] !== undefined,
        },
      ];
    });
}

// One build as facts, never a verdict: the app decides what runs, so a better engine needs no new file.
function buildFacts({ tag, digest, layers, config, tokenizer, blob, headers }) {
  const needed = layers.filter(isNeeded);
  const sum = (test) =>
    needed.filter((l) => test(l.name)).reduce((n, l) => n + l.size, 0);
  const formats = headers.flatMap(weightFormats);
  // A build is only as readable as its worst weight, so one that does not say its format speaks for all.
  const format =
    formats.find((f) => f.q[0] === null) ??
    formats.find((f) => f.q[1] === null) ??
    formats[0];
  const flash = sum((n) => n.endsWith(FLASH_TABLE));
  const embedding = sum(isEmbedding);
  const linear = sum(isLinear);
  return {
    tag,
    h: shortDigest(digest),
    d: sum(() => true),
    ...(flash ? { fl: flash } : {}),
    ...(embedding ? { e: embedding } : {}),
    ...(linear ? { l: linear } : {}),
    a: config?.model_type ?? "unknown",
    // With no weight to look at, whether the build is quantized stays unsaid.
    ...(headers.length > 0 ? { q: format?.q ?? null } : {}),
    ...(format ? { gs: formats.some((f) => f.hasGlobalScale) } : {}),
    ...(formats.some((f) => isEmbedding(f.name)) ? { hq: true } : {}),
    ...(tokenizer?.chat_template ? { t: true } : {}),
    c: blob?.capabilities ?? [],
  };
}

// The GGUF of a build made of that one file, or undefined.
function onlyGguf(layers) {
  const found = layers.filter((l) => l.mediaType === GGUF);
  return found.length === 1 && !layers.some(isTensor) ? found[0] : undefined;
}

// Where a key's value starts in a GGUF, after the key and the value's type; null when the key is not there.
function ggufValue(start, key) {
  const at = start.indexOf(key);
  return at < 0 ? null : at + key.length + GGUF_TYPE_BYTES;
}

// The bytes of the input table, which stays on flash unless it is the model's head as well: TernaryBuild.check.
function ternaryFlashBytes(start) {
  const tied = ggufValue(start, "prism.hadamard.tied_output");
  if (tied !== null && start.readUInt8(tied) !== 0) return 0;
  const width = ggufValue(start, "qwen35.embedding_length");
  const vocabulary = ggufValue(start, "tokenizer.ggml.tokens");
  if (width === null || vocabulary === null)
    throw new SourceError("a ternary GGUF without its sizes");
  const rows = Number(start.readBigUInt64LE(vocabulary + GGUF_TYPE_BYTES));
  const blocks = (rows * start.readUInt32LE(width)) / TERNARY_BLOCK_WEIGHTS;
  return blocks * TERNARY_BLOCK_BYTES;
}

// A ternary GGUF as facts, from the start of its file; null for any other. It is repacked at the size it has.
function ternaryFacts({ tag, digest, gguf, start }) {
  if (!start.includes(TERNARY_KEY)) return null;
  const flash = ternaryFlashBytes(start);
  return {
    tag,
    h: shortDigest(digest),
    d: gguf.size,
    ...(flash ? { fl: flash } : {}),
    l: gguf.size - flash,
    a: TERNARY_ARCHITECTURE,
    q: TERNARY_FORMAT,
    gs: false,
    hq: true,
    t: true,
    c: ["completion", "thinking"],
  };
}

module.exports = {
  SourceError,
  buildFacts,
  isCloudTag,
  isTensor,
  isWantedTag,
  onlyGguf,
  parseLibraryPage,
  parseSitemap,
  parseTags,
  sampleTensors,
  shortDigest,
  ternaryFacts,
};
