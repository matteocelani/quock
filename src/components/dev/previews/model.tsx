// Model sheet previews, one per frame of design/v2/30-model.html. Each mounts the real `ModelPickerView` with mock data
// (the cloud list is the live /api/tags answer of 2026-12-02 run through the real merge and ordering).

import React from "react";
import Pause from "lucide-react-native/icons/pause";
import CircleX from "lucide-react-native/icons/circle-x";
import CircleCheck from "lucide-react-native/icons/circle-check";
import Star from "lucide-react-native/icons/star";
import Trash2 from "lucide-react-native/icons/trash-2";
import { SizeChip } from "@/components/models/FamilyCard";
import {
  ModelPickerView,
  type ModelPickerViewProps,
  type PickerDialog,
} from "@/components/models/ModelPickerView";
import type { ChipMenuState } from "@/components/models/ChipMenu";
import type { CloudModel } from "@/modules/models/api/models";
import { mergeCloudModels } from "@/modules/models/api/models";
import { buildCloudList, type CloudFilter } from "@/modules/models/lib/cloudList";
import type { OnDeviceModelInfo } from "@/lib/onDevice/onDeviceLLM";
import type { OnDeviceDownload } from "@/modules/models/stores/onDeviceDownloads.store";

const GB = 1024 ** 3;
const noop = (): void => undefined;

// /api/tags names with their capabilities, minus the one without `completion`.
const TAGS: readonly (readonly [string, boolean])[] = [
  ["deepseek-v4.1-flash:1017", true],
  ["glm-5.2", false],
  ["gemma4:31b", true],
  ["nemotron-3-super", false],
  ["beam", false],
  ["kimi-k2.7-code", true],
  ["inkling-2-small", true],
  ["glm-5.3-flash", true],
  ["minimax-m3.1-flash", true],
  ["mimo-v2.6-flash", true],
  ["kimi-k2.6", true],
  ["kimi-k3.1-pro", true],
  ["minimax-m3", true],
  ["gpt-oss:120b", false],
  ["muse-spark-open", true],
  ["nemotron-3-ultra", false],
  ["deepseek-v4.1-flash", true],
  ["glm-5.3", false],
  ["gpt-oss:20b", false],
  ["mistral-large-4", true],
  ["mimo-v2.6-pro", true],
  ["kimi-k3", true],
  ["hy4", true],
  ["deepseek-v4-pro:0813", false],
];
const RECOMMENDED: CloudModel[] = ["glm-5.3-flash", "kimi-k3.1-pro", "deepseek-v4.1-flash"].map((name) => ({
  name: `${name}:cloud`,
  requiredPlan: "pro",
}));
const CLOUD_MODELS = mergeCloudModels(RECOMMENDED, TAGS.map(([name]) => name));
const DETAILS = new Map(
  TAGS.map(([name, hasVision]) => [
    name,
    { capabilities: ["completion", "tools", "thinking", ...(hasVision ? ["vision"] : [])], contextLength: null },
  ]),
);
const cloudList = (filters: readonly CloudFilter[] = [], query = ""): ReturnType<typeof buildCloudList> =>
  buildCloudList({ models: CLOUD_MODELS, details: DETAILS, filters, query });

const QWEN_08 = "qwen3.5:0.8b-mlx-bf16";
const QWEN_2 = "qwen3.5:2b-mlx-bf16";
const GEMMA_E2B = "gemma4:e2b-mlx-bf16";
const GEMMA_E4B = "gemma4:e4b-mlx-bf16";

function local(name: string, bytes: number): CloudModel {
  return { name, isOnDevice: true, bytes };
}
const QWENS = [local(QWEN_08, 0.7 * GB), local(QWEN_2, 1.6 * GB)];

// A pull 42% done at the design's pace: about three minutes left.
function runningDownload(): OnDeviceDownload {
  const now = Date.now();
  const total = 10.2 * GB;
  const completed = 4.3 * GB;
  const perSecond = (total - completed) / 180;
  return { completed, total, hasFailed: false, isPaused: false, startedAt: now - 120_000, startCompleted: completed - perSecond * 120 };
}
function stoppedDownload(overrides: Partial<OnDeviceDownload> = {}): OnDeviceDownload {
  return { ...runningDownload(), hasFailed: true, ...overrides };
}

interface Options {
  tab?: "local" | "cloud";
  status?: ModelPickerViewProps["cloud"]["status"];
  list?: ReturnType<typeof buildCloudList>;
  filters?: readonly CloudFilter[];
  query?: string;
  isDefaultMode?: boolean;
  activeName?: string;
  page?: "list" | "library";
  installed?: CloudModel[];
  downloads?: [string, OnDeviceDownload][];
  preparingName?: string | null;
  removedName?: string | null;
  dialog?: PickerDialog | null;
  menu?: ChipMenuState | null;
  startsScrolled?: "end" | number;
  openSwipeFor?: string;
}

const LIBRARY_CATALOG: OnDeviceModelInfo[] = [
  { model: QWEN_08, bytes: 1.6 * GB, capabilities: ["completion", "thinking"] },
  { model: QWEN_2, bytes: 4 * GB, capabilities: ["completion", "thinking"] },
  { model: GEMMA_E2B, bytes: 10.2 * GB, capabilities: ["completion"] },
  { model: GEMMA_E4B, bytes: 15.9 * GB, capabilities: ["completion"] },
];

function screen(options: Options = {}): React.ReactElement {
  const filters = options.filters ?? [];
  const query = options.query ?? "";
  const downloads = new Map(options.downloads ?? [[GEMMA_E2B, runningDownload()]]);
  const installed = options.installed ?? [...QWENS];
  return (
    <ModelPickerView
      visible
      onClose={noop}
      page={options.page ?? "list"}
      onPageChange={noop}
      isDefaultMode={options.isDefaultMode ?? false}
      tab={options.tab ?? "cloud"}
      onTabChange={noop}
      query={query}
      onQueryChange={noop}
      libraryQuery=""
      onLibraryQueryChange={noop}
      isOnDeviceEnabled
      activeName={options.activeName ?? "glm-5.3"}
      confirmingName={null}
      cloud={{
        status: options.status ?? "ready",
        list: options.status === "empty" ? buildCloudList({ models: [], details: new Map(), filters: [], query: "" }) : (options.list ?? cloudList(filters, query)),
        filters,
        onToggleFilter: noop,
        onClearFilters: noop,
        onRetry: noop,
        onSignIn: noop,
      }}
      onPickCloud={noop}
      local={{
        installed,
        downloads,
        preparingName: options.preparingName ?? null,
        removedName: options.removedName ?? null,
        freeBytes: 41.2 * GB,
        appleState: "available",
        actions: {
          onUse: noop,
          onSetDefault: noop,
          onRemove: noop,
          onResume: noop,
          onPause: noop,
          onCancelDownload: noop,
          canPause: true,
        },
      }}
      library={{ catalog: LIBRARY_CATALOG, isLoading: false, onRequestDownload: noop, onResume: noop }}
      {...(options.menu !== undefined ? { menuOverride: options.menu } : {})}
      {...(options.startsScrolled !== undefined ? { startsScrolled: options.startsScrolled } : {})}
      {...(options.openSwipeFor !== undefined ? { openSwipeFor: options.openSwipeFor } : {})}
      dialog={options.dialog ?? null}
      onDialogConfirm={noop}
      onDialogDismiss={noop}
    />
  );
}

// Local-tab states share one base: Qwen with 0.8b and 2b (2b in use), Gemma with one size.
function localScreen(options: Options = {}): React.ReactElement {
  return screen({ tab: "local", activeName: QWEN_2, ...options });
}

const sizeMenu: ChipMenuState = {
  rect: { x: 82, y: 448, width: 96, height: 32 },
  title: "qwen3.5:0.8b · 0.7 GB",
  chip: <SizeChip isLifted label="0.8b" tone="plain" bytesLabel="0.7 GB" />,
  items: [
    { label: "Use", icon: CircleCheck, onPress: noop },
    { label: "Set as Default", icon: Star, onPress: noop },
    { label: "Remove “0.8b”…", icon: Trash2, isDestructive: true, onPress: noop },
  ],
};
const downloadMenu: ChipMenuState = {
  rect: { x: 82, y: 565, width: 96, height: 32 },
  title: "gemma4:e2b · 4.3 of 10.2 GB",
  chip: <SizeChip isLifted label="e2b" tone="downloading" percent={42} />,
  items: [
    { label: "Pause Download", icon: Pause, onPress: noop },
    { label: "Cancel Download…", icon: CircleX, isDestructive: true, onPress: noop },
  ],
};

// The remove frames show Gemma fully installed, so the card holds one model and swipes.
const gemmaInstalled = [...QWENS, local(GEMMA_E2B, 3.9 * GB)];

export const previews: Record<string, () => React.ReactElement> = {
  "Model · cloud": () => screen(),
  "Model · cloud · scrolled": () => screen({ startsScrolled: "end" }),
  "Model · cloud · searching": () => localScreen({ tab: "cloud", query: "gemma", installed: [local(GEMMA_E2B, 3.9 * GB)], downloads: [] }),
  "Model · cloud · filtered": () => screen({ filters: ["vision", "usage"] }),
  "Model · local": () => localScreen(),
  "Model · local · size menu": () => localScreen({ menu: sizeMenu }),
  "Model · local · download menu": () => localScreen({ menu: downloadMenu }),
  "Model · local · get more models": () =>
    screen({ page: "library", tab: "local", installed: [...QWENS] }),
  "Model · offline": () => screen({ status: "offline" }),
  "Model · no matches": () => screen({ query: "llama" }),
  "Model · download confirm": () =>
    screen({
      page: "library",
      tab: "local",
      dialog: { kind: "download", entry: { model: GEMMA_E4B, bytes: 15.9 * GB, capabilities: ["completion"] }, isCompacted: true },
    }),
  "Model · remove · swipe": () =>
    localScreen({ installed: gemmaInstalled, downloads: [], openSwipeFor: "gemma4" }),
  "Model · remove · confirm": () =>
    localScreen({
      installed: gemmaInstalled,
      downloads: [],
      openSwipeFor: "gemma4",
      dialog: { kind: "remove", model: local(GEMMA_E2B, 3.9 * GB) },
    }),
  "Model · cancel download confirm": () =>
    localScreen({ dialog: { kind: "cancel", model: GEMMA_E2B, completedBytes: 4.3 * GB } }),
  "Model · in use removed": () =>
    localScreen({
      activeName: undefined,
      removedName: QWEN_2,
      installed: [local(QWEN_08, 0.7 * GB), local(GEMMA_E2B, 3.9 * GB)],
      downloads: [],
    }),
  "Model · preparing": () =>
    localScreen({ preparingName: QWEN_2, installed: [...QWENS, local(GEMMA_E2B, 3.9 * GB)], downloads: [] }),
  "Model · download stopped": () => localScreen({ downloads: [[GEMMA_E2B, stoppedDownload()]] }),
  "Model · loading": () => screen({ status: "loading" }),
  "Model · could not load": () => screen({ status: "error" }),
  "Model · no cloud models": () => screen({ status: "empty" }),
  "Model · default model": () => screen({ isDefaultMode: true, activeName: "glm-5.2" }),
  "Model · not enough storage": () =>
    localScreen({
      downloads: [
        [
          GEMMA_E2B,
          stoppedDownload({
            completed: 0,
            total: 4.2 * GB,
            errorMessage: "This model needs 4.2 GB of free storage and 1.1 GB is available.",
          }),
        ],
      ],
    }),
  "Model · files damaged": () =>
    localScreen({
      downloads: [
        [
          GEMMA_E2B,
          stoppedDownload({
            completed: 3.9 * GB,
            total: 3.9 * GB,
            errorMessage: "The files of gemma4:e2b are damaged. Remove the model and download it again.",
          }),
        ],
      ],
    }),
  // Needs the system's largest Dynamic Type (Accessibility 3) to match the frame.
  "Model · cloud · AX3": () => screen({ startsScrolled: 410 }),
};
