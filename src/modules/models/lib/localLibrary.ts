// What "Get More Models" lists: every model Ollama has for download, the ones that run here first, the rest with the
// reason they do not. Pure rules over the bundled file and the curated list; no request is made to list anything.

import type { OnDeviceModelInfo } from "@/lib/onDevice/onDeviceLLM";
import {
  COMPLETION_CAPABILITY,
  ENGINE_ARCHITECTURES,
  ENGINE_TEMPLATES,
  FLOAT_FORMAT_GROUPS,
  INSTALL_BODY_RATIO,
  INSTALL_HEAD_RATIO,
} from "@/modules/models/constants";
import { providerOf } from "@/modules/models/lib/catalog";
import { isQueryMatch } from "@/modules/models/lib/cloudList";
import {
  groupLocalModels,
  splitModelName,
} from "@/modules/models/lib/localModels";

// One MLX build in data/local-catalog.json: facts from the registry, in short keys because there are hundreds.
export interface LocalBuild {
  tag: string;
  // The first characters of the manifest's digest: the refresh script tells a republished tag by it.
  h?: string;
  // Bytes to download; of those, the ones that stay on flash, the embedding's and the linear layers'.
  d: number;
  fl?: number;
  e?: number;
  l?: number;
  // Architecture, and capabilities ("completion" is a model that chats).
  a: string;
  c: readonly string[];
  // Type and group size, null for full precision; left out where the first records could not prove either.
  q?: readonly [string | null, number | null] | null;
  // Whether any quantized weight has a scale of its own, which the engine has no slot for, and whether the embedding is
  // quantized already.
  gs?: boolean;
  hq?: boolean;
  // The build ships a chat template.
  t?: boolean;
}

export interface LocalCatalogModel {
  // Last changed on ollama.com, its pulls, and whether the site lists it for embeddings or decisions, not chat.
  u: string;
  p?: number;
  n?: boolean;
  cloud?: boolean;
  // Left out for a cloud-only model; empty when Ollama has no build an Apple device can run.
  b?: readonly LocalBuild[];
}
export type LocalCatalogModels = Readonly<Record<string, LocalCatalogModel>>;

export type UnavailableReason =
  | "noBuild"
  | "unsupported"
  | "notChat"
  | "tooBig";

export interface LibrarySize {
  model: string;
  label: string;
  // Null where only the live list knows it (Android, for a size it left out).
  bytes: number | null;
  isFit: boolean;
}
export interface LibraryModel {
  family: string;
  // The sizes Quock offers, smallest first; empty for a model with a reason.
  sizes: readonly LibrarySize[];
  // Null when at least one size can be downloaded here.
  reason: UnavailableReason | null;
}

// Loaded on first use, not at import, so the app never pays for the file at launch.
export function loadLocalCatalog(): LocalCatalogModels {
  const file =
    require("@/modules/models/data/local-catalog.json") as unknown as {
      models: LocalCatalogModels;
    };
  return file.models;
}

// The bytes the build holds in memory once installed, as InstallOptimizer.estimatedBytes counts them.
export function loadedBytes({
  d,
  fl = 0,
  e = 0,
  l = 0,
  q,
  hq = false,
}: LocalBuild): number {
  const compacted = q === null ? l : 0;
  return (
    d -
    fl -
    e -
    compacted +
    e * (hq ? 1 : INSTALL_HEAD_RATIO) +
    compacted * INSTALL_BODY_RATIO
  );
}

// What a download of this size takes on disk once installed: what it loads, plus the embedding table that stays on
// flash as it came. Scaled, since the live size may differ a little from the bundled one; null without the build's parts.
export function installedBytes(
  models: LocalCatalogModels,
  model: string,
  downloadBytes: number,
): number | null {
  const [family = "", tag] = model.split(":");
  const build = models[family]?.b?.find((b) => b.tag === tag);
  if (build?.l === undefined) return null;
  return (downloadBytes * (loadedBytes(build) + (build.fl ?? 0))) / build.d;
}

// The least the build could hold: a record that lacks a part must not make it look bigger than it is.
function leastLoadedBytes(build: LocalBuild): number {
  // No digest: nobody opened this build, and its download size may count layers the engine never loads.
  if (build.h === undefined) return 0;
  return build.l === undefined
    ? build.d * INSTALL_BODY_RATIO
    : loadedBytes(build);
}

function isTooBig(build: LocalBuild, budget: number | null): boolean {
  return budget !== null && leastLoadedBytes(build) > budget;
}

// Whether MLX reads the build's weights. Only a proven format counts, so an unproven build's size is never blamed.
function isReadable({ q, gs }: LocalBuild): boolean {
  if (q === undefined) return false;
  if (q === null) return true;
  const [type, group] = q;
  // The first records come from a single tensor, which says nothing of the others: they have no `gs`.
  if (type === null || gs !== false) return false;
  const fixed = FLOAT_FORMAT_GROUPS[type];
  return fixed === undefined
    ? group !== null
    : group === null || group === fixed;
}

function canEngineRun(build: LocalBuild): boolean {
  const { a, t } = build;
  return (
    ENGINE_ARCHITECTURES.has(a) &&
    isReadable(build) &&
    (t === true || ENGINE_TEMPLATES.has(a))
  );
}

// "Too big" only where size is all that is in the way: a small build the engine cannot read is a software limit.
function reasonFor(
  builds: readonly LocalBuild[],
  isForChat: boolean,
  budget: number | null,
): UnavailableReason {
  if (builds.length === 0) return isForChat ? "noBuild" : "notChat";
  const chat = builds.filter((b) => b.c.includes(COMPLETION_CAPABILITY));
  if (chat.length === 0) return "notChat";
  return chat.some(canEngineRun) && chat.every((b) => isTooBig(b, budget))
    ? "tooBig"
    : "unsupported";
}

// The bundled file against what the maintainer has run (`curated`) and what this device can hold.
export function bundledLibrary(
  models: LocalCatalogModels,
  curated: readonly string[],
  budget: number | null,
): LibraryModel[] {
  const builds = new Map(
    curated.map((model) => {
      const [family = "", tag] = model.split(":");
      return [model, models[family]?.b?.find((b) => b.tag === tag)] as const;
    }),
  );
  const offered = groupLocalModels(
    curated.map((name) => ({ name, bytes: builds.get(name)?.d ?? 0 })),
  ).map(({ family, sizes }): LibraryModel => {
    const checked = sizes.map((size): LibrarySize => {
      const build = builds.get(size.model);
      return {
        ...size,
        isFit: build === undefined || !isTooBig(build, budget),
      };
    });
    return checked.some((s) => s.isFit)
      ? { family, sizes: checked, reason: null }
      : { family, sizes: [], reason: "tooBig" };
  });
  const offeredNames = new Set(offered.map((m) => m.family));
  const others = Object.entries(models)
    .filter(([family]) => !offeredNames.has(family))
    .sort(([, a], [, b]) => (b.p ?? 0) - (a.p ?? 0))
    // A cloud-only model has nothing to download: it belongs to the Cloud tab.
    .flatMap(([family, { b, n }]): LibraryModel[] =>
      b === undefined
        ? []
        : [{ family, sizes: [], reason: reasonFor(b, n !== true, budget) }],
    );
  return [
    ...offered.filter((m) => m.reason === null),
    ...offered.filter((m) => m.reason !== null),
    ...others,
  ];
}

// Android's list, straight from its live check: the families with a size this phone can hold, and the curated sizes
// the check left out.
export function liveLibrary(
  entries: readonly OnDeviceModelInfo[],
  curated: readonly string[],
): LibraryModel[] {
  const found = new Set(entries.map((e) => e.model));
  const missing = curated
    .filter((model) => !found.has(model))
    .map((model) => ({ model, ...splitModelName(model) }));
  return groupLocalModels(
    entries.map((e) => ({ name: e.model, bytes: e.bytes })),
  ).map(({ family, sizes }) => ({
    family,
    sizes: [
      ...sizes.map((size): LibrarySize => ({ ...size, isFit: true })),
      ...missing
        .filter((m) => m.family === family)
        .map(
          ({ model, tag }): LibrarySize => ({
            model,
            label: tag,
            bytes: null,
            isFit: false,
          }),
        ),
    ],
    reason: null,
  }));
}

export interface LibraryCard {
  family: string;
  sizes: readonly LibrarySize[];
  // The labels of the sizes "Fits this iPhone" leaves out as too big. One with no bytes known is in neither list: on
  // Android its check may only have failed, so no reason given for it could be trusted.
  hidden: readonly string[];
}
export interface UnavailableModel {
  family: string;
  reason: UnavailableReason;
}
export interface LibraryList {
  cards: readonly LibraryCard[];
  unavailable: readonly UnavailableModel[];
}

// The filter shows what can be downloaded; a search looks through every model whatever the filter says. A tag Quock
// does not offer ("llama3.2:1b") still finds its model.
export function searchLibrary(
  models: readonly LibraryModel[],
  query: string,
  isFitsOnly: boolean,
): LibraryList {
  const needle = query.trim().toLowerCase();
  const isWhole = needle !== "" || !isFitsOnly;
  const isNamed = (family: string): boolean =>
    isQueryMatch(family, needle) ||
    needle.split(":")[0] === family ||
    isQueryMatch(providerOf(family)?.label ?? "", needle);
  const cards = models.flatMap(({ family, sizes, reason }): LibraryCard[] => {
    if (reason !== null) return [];
    const matching = sizes.filter((s) => isQueryMatch(s.model, needle));
    const found = matching.length > 0 || !isNamed(family) ? matching : sizes;
    if (found.length === 0) return [];
    return [
      {
        family,
        sizes: isWhole ? found : found.filter((s) => s.isFit),
        hidden: isWhole
          ? []
          : found
              .filter((s) => !s.isFit && s.bytes !== null)
              .map((s) => s.label),
      },
    ];
  });
  const unavailable = isWhole
    ? models.flatMap(({ family, reason }): UnavailableModel[] =>
        reason !== null && isNamed(family) ? [{ family, reason }] : [],
      )
    : [];
  return { cards, unavailable };
}
