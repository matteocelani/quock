// Dev only: every Settings frame, mounted from the real pages with stand-in samples; the pages' own queries still read
// the local database, and the frames' prefs are written to the settings store and restored on unmount.

import React, { useLayoutEffect, useState } from "react";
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
import { useSettingsStore, type SettingsPrefs } from "@/lib/stores/settings.store";
import type { AnchorRect } from "@/lib/types/geometry";
import { asFactId } from "@/lib/types/ids";

const KIB = 1024;
// The theme menu frame is scrolled past the profile header (its 164pt block and the 22pt gap under it).
const THEME_FRAME_SCROLL = 186;
const CONSENT_AT = new Date(2026, 2, 14, 12).getTime();
// Where the Theme row sits in the design frame, for its menu (the frame grows the menu 13pt below its top).
const SAMPLE_THEME_ANCHOR: AnchorRect = { top: 548, bottom: 600, left: 16, width: 370 };
const SAMPLE_FACT_ANCHOR: AnchorRect = { top: 392, bottom: 440, left: 16, width: 370 };
const SAMPLE_EDITED_FACT = "Prefers short answers, with bullets";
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
  isSignedIn: true,
};

// Sets persisted preferences for the frame and puts the user's own back when it unmounts. A layout effect, so the
// previous frame's restore (run on its unmount, before this mount) cannot overwrite the patch.
function useStoreOverride(patch: Partial<SettingsPrefs>): void {
  const [frozen] = useState(patch);
  useLayoutEffect(() => {
    const { applyPreviewPrefs } = useSettingsStore.getState();
    const before = applyPreviewPrefs(frozen);
    return (): void => {
      applyPreviewPrefs(before);
    };
  }, [frozen]);
}

const FRAME_PREFS = {
  hapticsEnabled: true,
  isMemoryEnabled: true,
  isAnswerNotificationEnabled: false,
  deepDiveInstruction: CUSTOM_DEEP_DIVE,
  webSearchInstruction: null,
  isOnDeviceOnly: false,
} as const;

interface SampleProps {
  sample?: Partial<SettingsSample>;
}

function Root({ sample }: SampleProps): React.ReactElement {
  useStoreOverride(FRAME_PREFS);
  return <SettingsRoot sample={{ ...ROOT, ...sample }} />;
}

function Memory({ sample }: SampleProps): React.ReactElement {
  useStoreOverride(FRAME_PREFS);
  return <MemoryView sample={{ ...ROOT, ...sample }} />;
}

function AiData({ sample }: SampleProps): React.ReactElement {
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
  "Settings · theme menu": () => <Root sample={{ overlay: "theme", scrollY: THEME_FRAME_SCROLL, themeAnchor: SAMPLE_THEME_ANCHOR }} />,
  "Settings · account": () => <AccountPage sample={ROOT} />,
  "Settings · text actions": () => <TextActions />,
  "Settings · edit deep dive": () => <EditDeepDive />,
  "Settings · memory": () => <Memory />,
  "Settings · memory fact menu": () => <Memory sample={{ overlay: "fact-menu", factAnchor: SAMPLE_FACT_ANCHOR }} />,
  "Settings · edit fact": () => <Memory sample={{ overlay: "edit-fact", draft: SAMPLE_EDITED_FACT }} />,
  "Settings · forget all": () => <Memory sample={{ overlay: "forget-all" }} />,
  "Settings · AI data": () => <AiData />,
  "Settings · AI data bottom": () => <AiData sample={{ isAtEnd: true }} />,
  "Settings · delete all data": () => <AiData sample={{ isAtEnd: true, overlay: "delete-all" }} />,
  "Settings · about": () => <AboutView sample={{ versionLabel: "0.2.1 (42)" }} />,
  "Settings · Ollama": () => <OllamaView />,
  "Settings · clear chats": () => <Root sample={{ isAtEnd: true, overlay: "clear" }} />,
  "Settings · AX3": () => <Root />,
};
