// Onboarding frames, each the real screen with mock props: no sign-in, nothing written. Only the system sign-in
// sheet loads a page, ollama.com's own.

import React from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";
import { EmptyState } from "@/components/chat/EmptyState";
import { ComposerView } from "@/components/chat/ComposerView";
import { LaunchOutline } from "@/components/onboarding/LaunchOutline";
import { FloatingHeaderView } from "@/components/layout/FloatingHeader";
import { ModelPickerView } from "@/components/models/ModelPickerView";
import { ConsentScreen, type ConsentScreenProps } from "@/components/onboarding/ConsentScreen";
import { WelcomeScreen } from "@/components/onboarding/WelcomeScreen";
import { Spinner } from "@/components/ui/Spinner";
import { componentLayout, iconSize } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { SIGN_IN_FAILED_DEFAULT } from "@/modules/auth/lib/signInError";
import { mergeCloudModels, type CloudModel } from "@/modules/models/api/models";
import { buildCloudList } from "@/modules/models/lib/cloudList";
import { homeHeroRoom } from "@/modules/chat/lib/homeHeroRoom";

const noop = (): void => undefined;
const SIGN_IN_URL = "https://ollama.com/signin";
const SESSION_SETTLE_MS = 1000;

function Consent(props: Partial<ConsentScreenProps>): React.ReactElement {
  const [isMemoryOn, setMemoryOn] = React.useState<boolean>(false);
  return (
    <ConsentScreen
      isOpening={false}
      errorMessage={null}
      isSignedIn={false}
      isMemoryOn={isMemoryOn}
      onMemoryChange={setMemoryOn}
      onAgree={noop}
      onUseOnDevice={noop}
      onOpenCloudDocs={noop}
      onOpenPrivacy={noop}
      onOpenTerms={noop}
      {...props}
    />
  );
}

function Checking(): React.ReactElement {
  const colors = useThemeColors();
  return (
    <LaunchOutline>
      <Spinner size={iconSize.xl} color={colors.labelSecondary} />
    </LaunchOutline>
  );
}

// The cloud list of Model · first run: the /api/tags names (vision flag) behind the model sheet's Cloud 24.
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
const RECOMMENDED: CloudModel[] = [
  "glm-5.3-flash",
  "kimi-k3.1-pro",
  "deepseek-v4.1-flash",
].map((name) => ({
  name: `${name}:cloud`,
  requiredPlan: "pro",
}));
const CLOUD_LIST = buildCloudList({
  models: mergeCloudModels(
    RECOMMENDED,
    TAGS.map(([name]) => name),
  ),
  details: new Map(
    TAGS.map(([name, hasVision]) => [
      name,
      {
        capabilities: [
          "completion",
          "tools",
          "thinking",
          ...(hasVision ? ["vision"] : []),
        ],
        contextLength: name === "minimax-m3.1-flash" ? 1_000_000 : null,
      },
    ]),
  ),
  filters: [],
  query: "",
});

// The model sheet as it first opens: nothing chosen yet, nothing downloaded, Cloud selected.
function FirstRunPicker(): React.ReactElement {
  return (
    <ModelPickerView
      isOpen
      onClose={noop}
      page="list"
      onPageChange={noop}
      isDefaultMode={false}
      tab="cloud"
      onTabChange={noop}
      query=""
      onQueryChange={noop}
      libraryQuery=""
      onLibraryQueryChange={noop}
      isOnDeviceEnabled
      activeName={undefined}
      confirmingName={null}
      cloud={{
        isSignedIn: true,
        status: "ready",
        error: null,
        list: CLOUD_LIST,
        filters: [],
        onToggleFilter: noop,
        onClearFilters: noop,
        onRetry: noop,
        onSignIn: noop,
      }}
      onPickCloud={noop}
      local={{
        installed: [],
        downloads: new Map(),
        preparingName: null,
        removedName: null,
        freeBytes: null,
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
      library={{
        catalog: [],
        isLoading: false,
        error: null,
        onRetry: noop,
        onRequestDownload: noop,
        onResume: noop,
      }}
      dialog={null}
      onDialogConfirm={noop}
      onDialogDismiss={noop}
    />
  );
}

interface FirstRunHomeProps {
  modelName: string | null;
  hero: { title: string; subtitle: string };
  overlay?: React.ReactNode;
}
// Home right after sign-in, laid out as ChatHome lays it out: the hero in the room under the header, the composer over it.
function FirstRunHome({
  modelName,
  hero,
  overlay,
}: FirstRunHomeProps): React.ReactElement {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = React.useState<string>("");
  const [isSearchOn, setSearchOn] = React.useState<boolean>(true);
  const [composerHeight, setComposerHeight] = React.useState<number>(0);
  // The same room ChatHome gives the hero: from the header's bottom to the composer stack.
  const room = homeHeroRoom({
    top: insets.top + componentLayout.floatingHeader.orbHeight,
    composerHeight,
    fieldGrowth: 0,
    keyboardHeight: 0,
    safeBottom: insets.bottom,
  });
  return (
    <View className="flex-1 bg-background">
      <EmptyState heroOverride={hero} room={room} />
      <FloatingHeaderView
        modelName={modelName}
        isOnDevice={false}
        isNewChat
        isChatPending={false}
        isPickerOpen={overlay !== undefined}
        onOpenChats={noop}
        onOpenModelPicker={noop}
        onMore={noop}
        onNewChat={noop}
      />
      <ComposerView
        text={draft}
        onChangeText={setDraft}
        isEditing={false}
        onStopEdit={noop}
        attachments={[]}
        isTotalTooLarge={false}
        onRemoveAttachment={noop}
        isAttachOpen={false}
        onToggleAttach={noop}
        panel={null}
        hasWebSearch
        isSearchOn={isSearchOn}
        onToggleSearch={(): void => setSearchOn((v) => !v)}
        hasThinking
        isThinkingOn={false}
        onToggleThinking={noop}
        isStopMode={false}
        isSendEnabled={false}
        onSend={noop}
        onSubmit={noop}
        isModelMissing={modelName === null}
        onPickModel={noop}
        shouldShowDisclaimer
        onHeightChange={setComposerHeight}
      />
      {overlay}
    </View>
  );
}

interface SystemSignInProps {
  isEphemeral: boolean;
}

// iOS draws the sign-in alert and the web sheet itself, so these previews raise the real ones over Consent: an
// ephemeral session skips straight to the sheet (ollama.com's own page), a shared one asks first.
function SystemSignIn({ isEphemeral }: SystemSignInProps): React.ReactElement {
  React.useEffect(() => {
    // iOS refuses a new session while the previous preview's one is still going away.
    const timer = setTimeout(() => {
      WebBrowser.openAuthSessionAsync(SIGN_IN_URL, null, {
        preferEphemeralSession: isEphemeral,
      }).catch((err: unknown) => {
        console.warn("[preview] auth session failed:", err);
      });
    }, SESSION_SETTLE_MS);
    return (): void => {
      clearTimeout(timer);
      WebBrowser.dismissAuthSession();
    };
  }, [isEphemeral]);
  return <Consent isOpening />;
}

export const previews: Record<string, () => React.ReactElement> = {
  "Onboarding · launch": () => <LaunchOutline />,
  "Onboarding · welcome": () => <WelcomeScreen onGetStarted={noop} />,
  "Onboarding · AI consent": () => <Consent />,
  "Onboarding · AI consent, details open": () => <Consent initialOpenKey="cloud" initialScrollY={82} />,
  "Onboarding · signing in": () => <Consent isOpening />,
  "Onboarding · sign-in error": () => <Consent errorMessage={SIGN_IN_FAILED_DEFAULT} />,
  // Captured with the simulator at AX3 (accessibility-extra-large): iOS sets the sizes, not the frame.
  "Onboarding · AI consent (AX3)": () => <Consent />,
  "System · checking sign-in": () => <Checking />,
  "System · sign-in alert": () => <SystemSignIn isEphemeral={false} />,
  "System · sign-in sheet": () => <SystemSignIn isEphemeral />,
  "Home · first run": () => (
    <FirstRunHome
      modelName="glm-5.3"
      hero={{
        title: "Welcome to Quock",
        subtitle: "Ask anything to get started.",
      }}
    />
  ),
  "Model · first run": () => (
    <FirstRunHome
      modelName={null}
      hero={{ title: "Good morning, Alex", subtitle: "What can I help with?" }}
      overlay={<FirstRunPicker />}
    />
  ),
};
