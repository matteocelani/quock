// Dev only: every Settings frame, mounted from the real pages with stand-in data (no network, no database reads or writes).

import React, { useEffect, useState } from "react";
import { AboutView } from "@/components/settings/AboutView";
import { AccountPage } from "@/components/settings/AccountPage";
import { AiDataView } from "@/components/settings/AiDataView";
import { MemoryView } from "@/components/settings/MemoryView";
import { OllamaView } from "@/components/settings/OllamaView";
import { SettingsRoot } from "@/components/settings/SettingsRoot";
import type { SettingsSample } from "@/components/settings/settingsSample";
import { TextActionEditPage } from "@/components/settings/TextActionEditPage";
import { TextActionsView } from "@/components/settings/TextActionsView";
import type { DbMemoryFact } from "@/lib/db/types";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { asFactId } from "@/lib/types/ids";

const KIB = 1024;
const CONSENT_AT = new Date(2026, 2, 14, 12).getTime();
const CUSTOM_DEEP_DIVE =
  "Go deeper on this: walk me through the reasoning, give two examples, then list the caveats:";

const FACTS: DbMemoryFact[] = [
  "Prefers to be called Alex",
  "Works as a product designer",
  "Prefers short answers",
  "Is learning Rust on weekends",
  "Uses Figma and VS Code every day",
].map((content, index) => ({ id: asFactId(index + 1), content, createdAt: index + 1 }));

const ROOT: SettingsSample = {
  name: "Alex Morgan",
  email: "alex@example.com",
  plan: "free",
  modelLabel: "glm-5.2",
  onDeviceSummary: "2 models · 2.6 GB",
  mineBytes: 48 * KIB,
  deviceBytes: 212 * KIB,
  facts: FACTS,
  agreedAt: CONSENT_AT,
};

// Sets persisted preferences for the frame and puts the user's own back when it unmounts.
function useStoreOverride(patch: Partial<ReturnType<typeof useSettingsStore.getState>>): void {
  const [previous] = useState(() => {
    const state = useSettingsStore.getState();
    const before: Record<string, unknown> = {};
    for (const key of Object.keys(patch)) before[key] = (state as unknown as Record<string, unknown>)[key];
    useSettingsStore.setState(patch);
    return before;
  });
  useEffect(
    () => (): void => {
      useSettingsStore.setState(previous as Partial<ReturnType<typeof useSettingsStore.getState>>);
    },
    [previous],
  );
}

const FRAME_PREFS = {
  hapticsEnabled: true,
  isMemoryEnabled: true,
  isAnswerNotificationEnabled: false,
  deepDiveInstruction: CUSTOM_DEEP_DIVE,
  webSearchInstruction: null,
  isOnDeviceOnly: false,
};

function Root({ sample }: { sample?: Partial<SettingsSample> }): React.ReactElement {
  useStoreOverride(FRAME_PREFS);
  return <SettingsRoot sample={{ ...ROOT, ...sample }} />;
}

function Memory({ sample }: { sample?: Partial<SettingsSample> }): React.ReactElement {
  useStoreOverride(FRAME_PREFS);
  return <MemoryView sample={{ ...ROOT, ...sample }} />;
}

function AiData({ sample }: { sample?: Partial<SettingsSample> }): React.ReactElement {
  useStoreOverride(FRAME_PREFS);
  return <AiDataView sample={{ ...ROOT, ...sample }} />;
}

function TextActions(): React.ReactElement {
  useStoreOverride(FRAME_PREFS);
  return <TextActionsView />;
}

function EditDeepDive(): React.ReactElement {
  useStoreOverride({ deepDiveInstruction: null });
  return <TextActionEditPage action="deepDive" initialDraft={CUSTOM_DEEP_DIVE} />;
}

export const previews: Record<string, () => React.ReactElement> = {
  "Settings · top": () => <Root />,
  "Settings · bottom": () => <Root sample={{ isAtEnd: true }} />,
  "Settings · theme menu": () => <Root sample={{ overlay: "theme" }} />,
  "Settings · account": () => <AccountPage sample={ROOT} />,
  "Settings · text actions": () => <TextActions />,
  "Settings · edit deep dive": () => <EditDeepDive />,
  "Settings · memory": () => <Memory />,
  "Settings · memory fact menu": () => <Memory sample={{ overlay: "fact-menu" }} />,
  "Settings · edit fact": () => <Memory sample={{ overlay: "edit-fact" }} />,
  "Settings · forget all": () => <Memory sample={{ overlay: "forget-all" }} />,
  "Settings · AI data": () => <AiData />,
  "Settings · AI data bottom": () => <AiData sample={{ isAtEnd: true }} />,
  "Settings · delete all data": () => <AiData sample={{ isAtEnd: true, overlay: "delete-all" }} />,
  "Settings · about": () => <AboutView />,
  "Settings · Ollama": () => <OllamaView />,
  "Settings · clear chats": () => <Root sample={{ isAtEnd: true, overlay: "clear" }} />,
  "Settings · AX3": () => <Root />,
};
