// Onboarding frames, each the real screen with mock props: no network, no sign-in, nothing written.

import React from "react";
import { View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { EmptyState } from "@/components/chat/EmptyState";
import { Composer } from "@/components/chat/Composer";
import { LaunchOutline } from "@/components/global/LaunchOutline";
import { FloatingHeader } from "@/components/layout/FloatingHeader";
import { ModelPickerSheet } from "@/components/models/ModelPickerSheet";
import { ConsentScreen, type ConsentScreenProps } from "@/components/onboarding/ConsentScreen";
import { WelcomeScreen } from "@/components/onboarding/WelcomeScreen";
import { Spinner } from "@/components/ui/Spinner";
import { iconSize } from "@/lib/design/tokens";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { useUIStore } from "@/lib/stores/ui.store";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { asChatId } from "@/lib/types/ids";
import { SIGN_IN_FAILED_DEFAULT } from "@/modules/auth/lib/signInError";
import type { CloudModel } from "@/modules/models/api/models";

const noop = (): void => undefined;
const AX3_FONT_SCALE = 1.8235;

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

const MOCK_CLOUD: CloudModel[] = [
  { name: "glm-5.3-flash", description: "Fast coding and multi-step tasks", isRecommended: true },
  { name: "kimi-k3.1-pro", description: "Long, multi-step work with tools", isRecommended: true },
  { name: "deepseek-v4.1-flash", description: "Fast at coding and using tools", isRecommended: true },
  { name: "glm-5.3", description: "Z.ai’s best model for coding" },
];

interface FirstRunHomeProps {
  isPickerOpen: boolean;
  hero: { title: string; subtitle: string };
}
// Home as it stands right after sign-in: the real header, hero and composer around the welcome copy.
function FirstRunHome({ isPickerOpen, hero }: FirstRunHomeProps): React.ReactElement {
  const queryClient = useQueryClient();
  const openModelPicker = useUIStore((s) => s.openModelPicker);
  const closeModelPicker = useUIStore((s) => s.closeModelPicker);
  const isOpen = useUIStore((s) => s.modelPickerOpen);
  React.useEffect(() => {
    queryClient.setQueryData(queryKeys.cloudModels(), MOCK_CLOUD);
    if (isPickerOpen) openModelPicker();
    return closeModelPicker;
  }, [isPickerOpen, openModelPicker, closeModelPicker, queryClient]);
  return (
    <View className="flex-1 bg-background">
      <View className="flex-1 pb-25" style={{ paddingTop: 118 }}>
        <EmptyState heroOverride={hero} />
      </View>
      <Composer
        chatId={asChatId("preview")}
        attachments={[]}
        onAttach={noop}
        onEditSend={noop}
        shouldShowDisclaimer
        onRemoveAttachment={noop}
        onClearAttachments={noop}
      />
      <FloatingHeader chatId={null} onNewChat={noop} />
      <ModelPickerSheet visible={isOpen} onClose={closeModelPicker} chatId={null} />
    </View>
  );
}

export const previews: Record<string, () => React.ReactElement> = {
  "Onboarding · launch": () => <LaunchOutline />,
  "Onboarding · welcome": () => <WelcomeScreen onGetStarted={noop} />,
  "Onboarding · AI consent": () => <Consent />,
  "Onboarding · AI consent, details open": () => <Consent initialOpenKey="cloud" initialScrollY={82} />,
  "Onboarding · signing in": () => <Consent isOpening />,
  "Onboarding · sign-in error": () => <Consent errorMessage={SIGN_IN_FAILED_DEFAULT} />,
  "Onboarding · AI consent (AX3)": () => <Consent fontScale={AX3_FONT_SCALE} />,
  "System · checking sign-in": () => <Checking />,
  // iOS draws the alert and the web sheet; behind them Consent sits in its opening state.
  "System · sign-in alert": () => <Consent isOpening />,
  "System · sign-in sheet": () => <Consent isOpening />,
  "Home · first run": () => (
    <FirstRunHome isPickerOpen={false} hero={{ title: "Welcome to Quock", subtitle: "Ask anything to get started." }} />
  ),
  "Model · first run": () => (
    <FirstRunHome isPickerOpen hero={{ title: "Good morning, Alex", subtitle: "What can I help with?" }} />
  ),
};
