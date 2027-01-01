// Persistent user preferences (theme, default model name, haptics, memory). Single Zustand store backed by MMKV via the `persist` middleware. Subscribers re-render the moment any field changes — replaces three MMKV-backed contexts/hooks (ThemeContext, useSelectedModel, useHaptics) with one source of truth.

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { isMac } from "@/lib/device/idiom";
import { mmkvStorage } from "@/lib/stores/mmkv-storage";

export type ThemeMode = "system" | "light" | "dark";

export interface SettingsPrefs {
  themeMode: ThemeMode;
  selectedModelName: string | null;
  hapticsEnabled: boolean;
  // Apple 5.1.2(i): epoch ms when the user explicitly consented to sending messages to Ollama Cloud, null until then.
  aiConsentAcceptedAt: number | null;
  // Which consent wording was accepted. Null on acceptances stored before versions existed, so they see the gate once more.
  aiConsentVersion: number | null;
  // The person chose Use On-Device Only at the consent: no Ollama account, no cloud consent. Cleared the moment they sign in or reset.
  isOnDeviceOnly: boolean;
  // On by default; off only stops memory being offered or injected, it never deletes the stored facts.
  isMemoryEnabled: boolean;
  // Off by default: turning it on is what asks iOS for permission, so nobody is prompted for a feature they never chose.
  isAnswerNotificationEnabled: boolean;
  // The in-context notification ask has been shown; it is never repeated.
  hasAskedAnswerNotification: boolean;
  // The build that last cleared the files deleted chats left behind; another build does it once more.
  sweptFilesBuild: string | null;
  // Excerpt-action instructions the user can reword. Null means "use the shipped default", so improving a default
  // reaches everyone instead of being shadowed by a copy written into storage on first launch.
  deepDiveInstruction: string | null;
  webSearchInstruction: string | null;
}

interface SettingsState extends SettingsPrefs {
  setThemeMode: (mode: ThemeMode) => void;
  setSelectedModelName: (name: string | null) => void;
  setHapticsEnabled: (enabled: boolean) => void;
  setMemoryEnabled: (isMemoryEnabled: boolean) => void;
  setAnswerNotificationEnabled: (isAnswerNotificationEnabled: boolean) => void;
  setHasAskedAnswerNotification: (hasAsked: boolean) => void;
  setSweptFilesBuild: (build: string) => void;
  acceptAiConsent: () => void;
  setOnDeviceOnly: (isOnDeviceOnly: boolean) => void;
  revokeAiConsent: () => void;
  /** Null (or blank) restores the shipped wording. */
  setDeepDiveInstruction: (instruction: string | null) => void;
  setWebSearchInstruction: (instruction: string | null) => void;
  // Dev previews only: sets a frame's prefs and returns the values it replaced, so the frame can put them back.
  applyPreviewPrefs: (patch: Partial<SettingsPrefs>) => Partial<SettingsPrefs>;
}

const DEFAULT_THEME: ThemeMode = "system";
const DEFAULT_HAPTICS = true;
const DEFAULT_MEMORY = true;
// Bumped when the consent text gains a new category of processing or recipient (PRIVACY.md §10); 2 added on-device
// memory, 3 the model registry.
export const AI_CONSENT_VERSION = 3;
// The Mac has words of its own (Ollama downloads the models there, and its account signs in), so they are counted apart:
// a change on one side never asks the other again. From 101, so an acceptance of the phone's words never passes here.
export const MAC_AI_CONSENT_VERSION = 101;

export function currentConsentVersion(): number {
  return isMac() ? MAC_AI_CONSENT_VERSION : AI_CONSENT_VERSION;
}

// Consent counts only for the current wording, so a bumped version re-shows the gate without touching anything else.
export function hasCurrentAiConsent(
  state: Pick<SettingsState, "aiConsentAcceptedAt" | "aiConsentVersion">,
): boolean {
  return (
    state.aiConsentAcceptedAt !== null &&
    state.aiConsentVersion !== null &&
    state.aiConsentVersion >= currentConsentVersion()
  );
}

// An instruction the user has blanked is not a valid prompt, so it collapses back to null = the shipped default.
export function normaliseInstruction(instruction: string | null): string | null {
  const trimmed = instruction?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set, get) => ({
      themeMode: DEFAULT_THEME,
      selectedModelName: null,
      hapticsEnabled: DEFAULT_HAPTICS,
      aiConsentAcceptedAt: null,
      aiConsentVersion: null,
      isOnDeviceOnly: false,
      isMemoryEnabled: DEFAULT_MEMORY,
      isAnswerNotificationEnabled: false,
      hasAskedAnswerNotification: false,
      sweptFilesBuild: null,
      deepDiveInstruction: null,
      webSearchInstruction: null,
      setThemeMode: (themeMode): void => {
        set({ themeMode });
      },
      setSelectedModelName: (selectedModelName): void => {
        set({ selectedModelName });
      },
      setHapticsEnabled: (hapticsEnabled): void => {
        set({ hapticsEnabled });
      },
      setMemoryEnabled: (isMemoryEnabled): void => {
        set({ isMemoryEnabled });
      },
      setAnswerNotificationEnabled: (isAnswerNotificationEnabled): void => {
        set({ isAnswerNotificationEnabled });
      },
      setHasAskedAnswerNotification: (hasAskedAnswerNotification): void => {
        set({ hasAskedAnswerNotification });
      },
      setSweptFilesBuild: (sweptFilesBuild): void => {
        set({ sweptFilesBuild });
      },
      acceptAiConsent: (): void => {
        set({
          aiConsentAcceptedAt: Date.now(),
          aiConsentVersion: currentConsentVersion(),
        });
      },
      setOnDeviceOnly: (isOnDeviceOnly): void => {
        set({ isOnDeviceOnly });
      },
      revokeAiConsent: (): void => {
        set({
          aiConsentAcceptedAt: null,
          aiConsentVersion: null,
          isOnDeviceOnly: false,
        });
      },
      setDeepDiveInstruction: (instruction): void => {
        set({ deepDiveInstruction: normaliseInstruction(instruction) });
      },
      setWebSearchInstruction: (instruction): void => {
        set({ webSearchInstruction: normaliseInstruction(instruction) });
      },
      applyPreviewPrefs: (patch): Partial<SettingsPrefs> => {
        const state = get();
        const before = Object.fromEntries(
          Object.keys(patch).map((key) => [key, state[key as keyof SettingsPrefs]]),
        ) as Partial<SettingsPrefs>;
        set(patch);
        return before;
      },
    }),
    {
      name: "quock.settings",
      storage: createJSONStorage(() => mmkvStorage),
      // Stays 1: new fields need no migrate fn, the default merge fills them; a bump without one discards stored state.
      version: 1,
      // Only the user-visible prefs persist; action fns are recreated by `create` on each app boot.
      partialize: (state) => ({
        themeMode: state.themeMode,
        selectedModelName: state.selectedModelName,
        hapticsEnabled: state.hapticsEnabled,
        aiConsentAcceptedAt: state.aiConsentAcceptedAt,
        aiConsentVersion: state.aiConsentVersion,
        isOnDeviceOnly: state.isOnDeviceOnly,
        isMemoryEnabled: state.isMemoryEnabled,
        isAnswerNotificationEnabled: state.isAnswerNotificationEnabled,
        hasAskedAnswerNotification: state.hasAskedAnswerNotification,
        sweptFilesBuild: state.sweptFilesBuild,
        deepDiveInstruction: state.deepDiveInstruction,
        webSearchInstruction: state.webSearchInstruction,
      }),
    },
  ),
);
