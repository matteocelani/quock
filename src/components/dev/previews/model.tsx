// Model sheet previews, one per frame of design/v2/30-model.html. Each mounts the real `ModelPickerView` with mock data
// (the cloud list is the live /api/tags answer of 2026-12-02 run through the real merge and ordering).

import React, { useEffect, useState } from "react";
import { View } from "react-native";
import Pause from "lucide-react-native/icons/pause";
import CircleX from "lucide-react-native/icons/circle-x";
import CircleCheck from "lucide-react-native/icons/circle-check";
import Star from "lucide-react-native/icons/star";
import Trash2 from "lucide-react-native/icons/trash-2";
import { EmptyState } from "@/components/chat/EmptyState";
import { FloatingHeaderView } from "@/components/layout/FloatingHeader";
import { PREVIEW_PROFILE } from "@/components/dev/previews/previewProfile";
import { SizeChip } from "@/components/models/FamilyCard";
import { SettingsRoot } from "@/components/settings/SettingsRoot";
import { NetworkError } from "@/lib/api/errors";
import { BYTES_PER_GB, MS_PER_SECOND } from "@/lib/constants/magic-numbers";
import { componentLayout } from "@/lib/design/tokens";
import { useDevice } from "@/lib/device/DeviceProvider";
import { APPLE_INTELLIGENCE_LABEL, APPLE_INTELLIGENCE_MODEL, type AppleIntelligenceState } from "@/lib/onDevice/appleIntelligence";
import { useOverlayStoreApi } from "@/lib/stores/overlay.store";
import { formatModelName } from "@/modules/models/lib/formatModelName";
import { splitModelName } from "@/modules/models/lib/localModels";
import { ModelPickerView } from "@/components/models/ModelPickerView";
import type { ChipMenuState } from "@/components/models/ChipMenu";
import type { PickerDialog } from "@/modules/models/lib/modelPicker";
import type { CloudModel } from "@/modules/models/api/models";
import { mergeCloudModels } from "@/modules/models/api/models";
import { buildCloudList, type CloudFilter } from "@/modules/models/lib/cloudList";
import { ON_DEVICE_CATALOG_APPLE } from "@/lib/onDevice/catalog";
import type { OnDeviceModelInfo } from "@/lib/onDevice/onDeviceLLM";
import { liveLibrary } from "@/modules/models/lib/localLibrary";
import type { OnDeviceDownload } from "@/modules/models/stores/onDeviceDownloads.store";

const SHEET_OPEN_DELAY_MS = 600;
const DOWNLOAD_ELAPSED_S = 120;
const DOWNLOAD_REMAINING_S = 170;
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
// /api/show as the frames read it: minimax-m3.1-flash reports a window of a million tokens, so it counts as 1M.
const DETAILS = new Map(
  TAGS.map(([name, hasVision]) => [
    name,
    {
      capabilities: ["completion", "tools", "thinking", ...(hasVision ? ["vision"] : [])],
      contextLength: name === "minimax-m3.1-flash" ? 1_000_000 : null,
    },
  ]),
);
export const cloudList = (filters: readonly CloudFilter[] = [], query = "", inUseName?: string): ReturnType<typeof buildCloudList> =>
  buildCloudList({ models: CLOUD_MODELS, details: DETAILS, filters, query, inUseName });

export const QWEN_08 = "qwen3.5:0.8b-mlx-bf16";
export const QWEN_2 = "qwen3.5:2b-mlx-bf16";
export const GEMMA_E2B = "gemma4:e2b-mlx-bf16";
const GEMMA_E4B = "gemma4:e4b-mlx-bf16";

export function local(name: string, bytes: number): CloudModel {
  return { name, isOnDevice: true, bytes };
}
export const QWENS = [local(QWEN_08, 0.7 * BYTES_PER_GB), local(QWEN_2, 1.6 * BYTES_PER_GB)];

// A pull 42% done at the design's pace: a little under three minutes left, so it reads "about 3 min".
function runningDownload(): OnDeviceDownload {
  const now = Date.now();
  const total = 10.2 * BYTES_PER_GB;
  const completed = 4.3 * BYTES_PER_GB;
  const perSecond = (total - completed) / DOWNLOAD_REMAINING_S;
  return { completed, total, hasFailed: false, isPaused: false, startedAt: now - DOWNLOAD_ELAPSED_S * MS_PER_SECOND, startCompleted: completed - perSecond * DOWNLOAD_ELAPSED_S };
}
function stoppedDownload(overrides: Partial<OnDeviceDownload> = {}): OnDeviceDownload {
  return { ...runningDownload(), hasFailed: true, ...overrides };
}

// What the sheet covers: Home with this model in the header pill (null: "Select model"), or Settings.
export type Behind = { model: string | null } | "settings";

interface BackdropProps {
  behind: Behind;
}

// Home as the frames draw it behind the sheet: the header and the hero (the sheet hides the composer).
export function Backdrop({ behind }: BackdropProps): React.ReactElement {
  const { insets } = useDevice();
  const overlay = useOverlayStoreApi();
  // The header behind the sheet draws as it does with the picker open.
  useEffect(() => {
    overlay.getState().openModelPicker(overlay.getState().modelPicker.mode);
  }, [overlay]);
  if (behind === "settings") return <SettingsRoot sample={{ name: "Alex Morgan", email: "alex@example.com", plan: "free", modelLabel: "glm-5.2" }} />;
  const name = behind.model;
  const isOnDevice = name !== null && (name.includes("-mlx") || name === APPLE_INTELLIGENCE_MODEL);
  const parts = name === null ? null : splitModelName(name);
  return (
    <View className="flex-1 bg-background">
      <View className="flex-1 pb-25" style={{ paddingTop: insets.top + componentLayout.floatingHeader.height }}>
        <EmptyState heroOverride={{ title: "Good morning, Alex", subtitle: "What can I help with?" }} />
      </View>
      <FloatingHeaderView
        modelName={
          name === null || parts === null
            ? null
            : name === APPLE_INTELLIGENCE_MODEL
              ? APPLE_INTELLIGENCE_LABEL
              : isOnDevice
                ? `${parts.family}:${parts.tag}`
                : formatModelName(name)
        }
        isOnDevice={isOnDevice}
        isAppleIntelligence={name === APPLE_INTELLIGENCE_MODEL}
        isNewChat
        isChatPending={false}
        profile={PREVIEW_PROFILE}
        onOpenChats={noop}
        onOpenModelPicker={noop}
        onMore={noop}
        onNewChat={noop}
      />
    </View>
  );
}

interface DeferredOpenProps {
  render: (isOpen: boolean) => React.ReactElement;
}

// Opens the sheet a beat after the page: a Modal presented while the previous preview's one is still going away never
// shows on iOS.
function DeferredOpen({ render }: DeferredOpenProps): React.ReactElement {
  const [isReady, setIsReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsReady(true), SHEET_OPEN_DELAY_MS);
    return (): void => clearTimeout(timer);
  }, []);
  return render(isReady);
}

interface Options {
  behind?: Behind;
  tab?: "local" | "cloud";
  status?: "loading" | "offline" | "error" | "empty" | "ready";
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
  freeBytes?: number;
  appleState?: AppleIntelligenceState;
  shouldFocusSearch?: boolean;
}

const LIBRARY_ENTRIES: OnDeviceModelInfo[] = [
  { model: QWEN_08, bytes: 1.6 * BYTES_PER_GB, capabilities: ["completion", "thinking"] },
  { model: QWEN_2, bytes: 4 * BYTES_PER_GB, capabilities: ["completion", "thinking"] },
  { model: GEMMA_E2B, bytes: 10.2 * BYTES_PER_GB, capabilities: ["completion"] },
  { model: GEMMA_E4B, bytes: 15.9 * BYTES_PER_GB, capabilities: ["completion"] },
];
const LIBRARY_MODELS = liveLibrary(LIBRARY_ENTRIES, ON_DEVICE_CATALOG_APPLE);

export function screen(options: Options = {}): React.ReactElement {
  const filters = options.filters ?? [];
  const query = options.query ?? "";
  const downloads = new Map(options.downloads ?? [[GEMMA_E2B, runningDownload()]]);
  const installed = options.installed ?? [...QWENS];
  const activeName = options.activeName ?? "glm-5.3";
  return (
    <>
      <Backdrop behind={options.behind ?? { model: activeName }} />
      <DeferredOpen
        render={(isOpen) => (
          <ModelPickerView
            isOpen={isOpen}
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
            isLibraryEnabled
            canUseLocalModel
            activeName={activeName}
            confirmingName={null}
            cloud={{
              isSignedIn: true,
              status: options.status === "loading" ? "loading" : options.status === "offline" || options.status === "error" ? "error" : "ready",
              error: options.status === "offline" ? new NetworkError() : options.status === "error" ? new Error("Preview") : null,
              // Offline keeps the list it already had; a failed first read and an empty catalogue have none.
              list: options.status === "empty" || options.status === "error" ? buildCloudList({ models: [], details: new Map(), filters: [], query: "" }) : (options.list ?? cloudList(filters, query, activeName)),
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
              freeBytes: options.freeBytes ?? 41.2 * BYTES_PER_GB,
              appleState: options.appleState ?? "available",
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
            library={{
              models: LIBRARY_MODELS,
              isLoading: false,
              error: null,
              onRetry: noop,
              checkingModel: null,
              onRequestDownload: noop,
              onResume: noop,
              isFitsOnly: true,
              onToggleFits: noop,
            }}
            {...(options.menu !== undefined ? { menuOverride: options.menu } : {})}
            {...(options.startsScrolled !== undefined ? { startsScrolled: options.startsScrolled } : {})}
            {...(options.openSwipeFor !== undefined ? { openSwipeFor: options.openSwipeFor } : {})}
            dialog={options.dialog ?? null}
            onDialogConfirm={noop}
            onDialogDismiss={noop}
            {...(options.shouldFocusSearch === true ? { shouldFocusSearch: true } : {})}
          />
        )}
      />
    </>
  );
}

// Local-tab states share one base: Qwen with 0.8b and 2b (2b in use), Gemma with one size.
export function localScreen(options: Options = {}): React.ReactElement {
  return screen({ tab: "local", activeName: QWEN_2, ...options });
}

const SIZE_MENU: ChipMenuState = {
  anchor: { top: 448, bottom: 480, left: 82, width: 96 },
  title: "qwen3.5:0.8b · 0.7 GB",
  chip: <SizeChip isLifted label="0.8b" state="plain" bytesLabel="0.7 GB" />,
  items: [
    { label: "Use", icon: CircleCheck, onPress: noop },
    { label: "Set as Default", icon: Star, onPress: noop },
    { label: "Remove “0.8b”…", icon: Trash2, tone: "destructive", onPress: noop },
  ],
};
const DOWNLOAD_MENU: ChipMenuState = {
  anchor: { top: 565, bottom: 597, left: 82, width: 96 },
  title: "gemma4:e2b · 4.3 of 10.2 GB",
  chip: <SizeChip isLifted label="e2b" state="downloading" percent={42} />,
  items: [
    { label: "Pause Download", icon: Pause, onPress: noop },
    { label: "Cancel Download…", icon: CircleX, tone: "destructive", onPress: noop },
  ],
};

// The remove frames show Gemma fully installed, so the card holds one model and swipes.
const GEMMA_INSTALLED = [...QWENS, local(GEMMA_E2B, 3.9 * BYTES_PER_GB)];

export const previews: Record<string, () => React.ReactElement> = {
  "Model · cloud": () => screen(),
  "Model · cloud · scrolled": () => screen({ startsScrolled: 1231 }),
  "Model · cloud · searching": () =>
    screen({ query: "gemma", installed: [local(GEMMA_E2B, 3.9 * BYTES_PER_GB)], downloads: [], shouldFocusSearch: true }),
  "Model · cloud · filtered": () => screen({ filters: ["vision", "usage"] }),
  "Model · local": () => localScreen(),
  "Model · local · size menu": () => localScreen({ menu: SIZE_MENU }),
  "Model · local · download menu": () => localScreen({ menu: DOWNLOAD_MENU }),
  "Model · local · get more models": () => localScreen({ page: "library", installed: [...QWENS] }),
  "Model · offline": () => screen({ status: "offline" }),
  "Model · no matches": () => screen({ query: "llama", shouldFocusSearch: true }),
  "Model · download confirm": () =>
    localScreen({
      page: "library",
      dialog: {
        kind: "download",
        entry: { model: GEMMA_E4B, bytes: 15.9 * BYTES_PER_GB },
        installedBytes: 10.2 * BYTES_PER_GB,
      },
    }),
  "Model · remove · swipe": () =>
    localScreen({ installed: GEMMA_INSTALLED, downloads: [], openSwipeFor: "gemma4", freeBytes: 37.3 * BYTES_PER_GB }),
  "Model · remove · confirm": () =>
    localScreen({
      installed: GEMMA_INSTALLED,
      downloads: [],
      openSwipeFor: "gemma4",
      freeBytes: 37.3 * BYTES_PER_GB,
      dialog: { kind: "remove", models: [local(GEMMA_E2B, 3.9 * BYTES_PER_GB)] },
    }),
  "Model · cancel download confirm": () =>
    localScreen({ dialog: { kind: "cancel", model: GEMMA_E2B, completedBytes: 4.3 * BYTES_PER_GB } }),
  "Model · in use removed": () =>
    localScreen({
      activeName: undefined,
      behind: { model: null },
      freeBytes: 38.9 * BYTES_PER_GB,
      removedName: QWEN_2,
      installed: [local(QWEN_08, 0.7 * BYTES_PER_GB), local(GEMMA_E2B, 3.9 * BYTES_PER_GB)],
      downloads: [],
    }),
  "Model · preparing": () =>
    localScreen({
      preparingName: QWEN_2,
      installed: [...QWENS, local(GEMMA_E2B, 3.9 * BYTES_PER_GB)],
      downloads: [],
      freeBytes: 37.3 * BYTES_PER_GB,
    }),
  "Model · download stopped": () => localScreen({ downloads: [[GEMMA_E2B, stoppedDownload()]] }),
  "Model · loading": () => screen({ status: "loading", behind: { model: null } }),
  "Model · could not load": () => screen({ status: "error", behind: { model: null } }),
  "Model · no cloud models": () => screen({ status: "empty", behind: { model: null } }),
  "Model · default model": () => screen({ isDefaultMode: true, activeName: "glm-5.2", behind: "settings" }),
  "Model · not enough storage": () =>
    localScreen({
      freeBytes: 1.1 * BYTES_PER_GB,
      downloads: [
        [
          GEMMA_E2B,
          stoppedDownload({
            completed: 0,
            total: 4.2 * BYTES_PER_GB,
            errorMessage: "This model needs 4.2 GB of free storage and 1.1 GB is available.",
          }),
        ],
      ],
    }),
  "Model · files damaged": () =>
    localScreen({
      freeBytes: 37.3 * BYTES_PER_GB,
      downloads: [
        [
          GEMMA_E2B,
          stoppedDownload({
            completed: 3.9 * BYTES_PER_GB,
            total: 3.9 * BYTES_PER_GB,
            errorMessage: "The files of gemma4:e2b are damaged. Remove the model and download it again.",
          }),
        ],
      ],
    }),
  // Needs the system's largest Dynamic Type (Accessibility 3) to match the frame.
  "Model · cloud · AX3": () => screen({ startsScrolled: 196 }),
};
