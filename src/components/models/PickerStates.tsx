// The picker's states (signed out, offline, could not load, no cloud models), the inline notice above the list and the
// link card that leads into the Ollama library.

import React from "react";
import { Text, View } from "react-native";
import ArrowDownToLine from "lucide-react-native/icons/arrow-down-to-line";
import CloudAlert from "lucide-react-native/icons/cloud-alert";
import CloudIcon from "lucide-react-native/icons/cloud";
import CloudOff from "lucide-react-native/icons/cloud-off";
import Info from "lucide-react-native/icons/info";
import LogIn from "lucide-react-native/icons/log-in";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import Smartphone from "lucide-react-native/icons/smartphone";
import { ProviderLogo } from "@/components/models/ProviderLogo";
import type { StateAction, StateContent } from "@/components/patterns/StateView";
import { Section } from "@/components/patterns/Section";
import { ListRow } from "@/components/patterns/ListRow";
import { componentLayout, iconSize, strokeWidth } from "@/lib/design/tokens";
import { NetworkError } from "@/lib/api/errors";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { DEVICE_NOUN } from "@/modules/models/lib/localModels";

const MP = componentLayout.modelPicker;

// `onUseLocal` is null where this phone cannot run models: the states then leave out what still works here.
type UseLocal = (() => void) | null;

function localAction(onUseLocal: UseLocal, variant: StateAction["variant"]): StateAction[] {
  return onUseLocal === null
    ? []
    : [{ label: `Use a Model on This ${DEVICE_NOUN}`, icon: Smartphone, onPress: onUseLocal, variant, testID: "model-use-local" }];
}

function tryAgainAction(retry: () => void, variant: StateAction["variant"]): StateAction {
  return { label: "Try Again", icon: RotateCw, onPress: retry, variant, testID: "model-retry" };
}

function stillWorksLine(onUseLocal: UseLocal): string {
  return onUseLocal === null ? "" : `Models on this ${DEVICE_NOUN} still work.`;
}

export function signedOutState(onSignIn: () => void): StateContent {
  return {
    icon: CloudIcon,
    title: "Sign in to use cloud models",
    message: `Models on this ${DEVICE_NOUN} work without an account.`,
    actions: [{ label: "Sign In", icon: LogIn, onPress: onSignIn, testID: "model-sign-in" }],
    testID: "model-signed-out",
  };
}

// design: 30-model.html#Model · offline
// design: 30-model.html#Model · could not load
export function cloudFailedState(error: unknown, retry: () => void, onUseLocal: UseLocal): StateContent {
  const stillWorks = stillWorksLine(onUseLocal);
  const lines = (first: string): string[] => (stillWorks ? [first, stillWorks] : [first]);
  return error instanceof NetworkError
    ? {
        icon: CloudOff,
        title: "You’re offline",
        message: lines("Cloud models need a connection."),
        actions: [...localAction(onUseLocal, "primary"), tryAgainAction(retry, onUseLocal === null ? "primary" : "secondary")],
        testID: "model-offline",
      }
    : {
        icon: CloudAlert,
        title: "Couldn’t load models",
        message: lines("Ollama couldn’t be reached this time."),
        actions: [tryAgainAction(retry, "primary"), ...localAction(onUseLocal, "secondary")],
        testID: "model-error",
      };
}

// design: 30-model.html#Model · no cloud models
export function noCloudModelsState(onUseLocal: UseLocal): StateContent {
  const stillWorks = stillWorksLine(onUseLocal);
  const first = "Ollama has no cloud models for this account right now.";
  return {
    icon: CloudIcon,
    title: "No cloud models available",
    // One paragraph: it wraps where the width and the text size put the break.
    message: stillWorks ? `${first} ${stillWorks}` : first,
    actions: localAction(onUseLocal, "primary"),
    testID: "model-empty",
  };
}

// One quiet line above the list, no card: used when the model in use was removed.
export function PickerNotice({ text }: { text: string }): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View className="flex-row items-center" style={{ gap: MP.notice.gap, paddingHorizontal: MP.notice.padX }}>
      <Info size={iconSize.md} color={colors.labelSecondary} strokeWidth={strokeWidth.heavy} />
      <Text className="flex-1 font-sans text-footnote text-label-secondary">{text}</Text>
    </View>
  );
}

interface LibraryLinkCardProps {
  title: string;
  subtitle: string;
  onPress: () => void;
  // "md" is Get more models (a full-size card row); "sm" the Search the Ollama library row under search results.
  size?: "md" | "sm";
  testID?: string;
}
export function LibraryLinkCard({ title, subtitle, onPress, size = "md", testID }: LibraryLinkCardProps): React.ReactElement {
  const colors = useThemeColors();
  const link = MP.libraryLink[size];
  return (
    <Section isRaised hasSeparators={false}>
      <ListRow
        leading={
          <ProviderLogo provider={null} size={size}>
            <ArrowDownToLine size={link.glyph} color={colors.primary} strokeWidth={strokeWidth.bold} />
          </ProviderLogo>
        }
        label={title}
        subtitle={subtitle}
        tone="accent"
        titleVariant={size === "md" ? "headline" : "body"}
        subtitleLines={1}
        bodyGap={MP.familyCard.lineGap}
        accessory="chevron"
        minHeight={link.minHeight}
        padY={link.padY}
        padLeft={MP.rowPadX}
        onPress={onPress}
        testID={testID}
      />
    </Section>
  );
}
