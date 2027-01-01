// The composer's bottom row: what the next message carries on the left, the model that will answer it beside Send.

import ArrowUp from "lucide-react-native/icons/arrow-up";
import Brain from "lucide-react-native/icons/brain";
import Cloud from "lucide-react-native/icons/cloud";
import Globe from "lucide-react-native/icons/globe";
import Laptop from "lucide-react-native/icons/laptop";
import Plus from "lucide-react-native/icons/plus";
import Sparkles from "lucide-react-native/icons/sparkles";
import React, { useCallback, useEffect, useMemo, useRef } from "react";
import { View } from "react-native";
import { registerMacCommands } from "@/components/mac/commandRegistry";
import { MacComposerPill } from "@/components/mac/MacComposerPill";
import { MacIconButton } from "@/components/mac/MacIconButton";
import { MacPressable } from "@/components/mac/MacPressable";
import { MacTabStop } from "@/components/mac/MacTabStop";
import { askAboutOtherAccount } from "@/components/mac/onboarding/MacAccountQuestions";
import { readThinkingItem, thinkingItems, thinkingLabel } from "@/components/mac/thinkingMenu";
import { useMacModelMenu } from "@/components/mac/useMacModelMenu";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { macComposer } from "@/lib/design/tokens/components/mac";
import { useDevice } from "@/lib/device/DeviceProvider";
import { MacControl, type MacControlHandle } from "@/lib/mac/MacControl";
import { isLocalModelName } from "@/lib/ollama/modelNames";
import { APPLE_INTELLIGENCE_MODEL } from "@/lib/onDevice/appleIntelligence";
import type { ChatId } from "@/lib/types/ids";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { useSignInFromMac } from "@/modules/auth/hooks/useSignInFromMac";
import { askMacConsent } from "@/modules/auth/stores/macConsent.store";
import { useChatThinking } from "@/modules/chat/hooks/useChatThinking";
import { useWebSearchBlock } from "@/modules/chat/hooks/useSendBlock";
import type { CloudModel } from "@/modules/models/api/models";
import { formatModelName } from "@/modules/models/lib/formatModelName";

const CARD = macComposer;

// Off, it says where the words go before they are sent there.
function searchTooltip(isCloudOff: boolean, isOn: boolean): string {
  if (isCloudOff) return "Web search is off because cloud is turned off in Ollama";
  return isOn ? "Search the web" : "Search the web. Searches go to Ollama's servers.";
}

export interface MacComposerBarProps {
  chatId: ChatId;
  modelRef: React.RefObject<MacControlHandle | null>;
  model: CloudModel | null;
  // The name on the pill: a pinned model that cannot be resolved still shows its own.
  modelName: string | null;
  onPickModel: (model: CloudModel) => void;
  onAttach: () => void;
  hasWebSearch: boolean;
  isSearchOn: boolean;
  onToggleSearch: () => void;
  isStopMode: boolean;
  isSendEnabled: boolean;
  onSend: () => void;
}

export function MacComposerBar({
  chatId,
  modelRef,
  model,
  modelName,
  onPickModel,
  onAttach,
  hasWebSearch,
  isSearchOn,
  onToggleSearch,
  isStopMode,
  isSendEnabled,
  onSend,
}: MacComposerBarProps): React.ReactElement {
  const colors = useThemeColors();
  const { column } = useDevice();
  const searchBlock = useWebSearchBlock(model?.name);
  const thinking = useChatThinking(chatId, model?.name);
  const menu = useMacModelMenu({ selectedName: model?.name ?? null, onSelect: onPickModel, isManageShown: true });
  // Search needs the consent and Ollama's account; asking for it is what turning it on means then.
  const signIn = useSignInFromMac();
  const toggleSearch = useCallback((): void => {
    const turnOn = (isOpen: boolean): void => {
      if (isOpen && !isSearchOn) onToggleSearch();
    };
    if (searchBlock === "noConsent" || searchBlock === "signedOut") {
      (searchBlock === "noConsent" ? askMacConsent() : signIn())
        .then(turnOn)
        .catch((err: unknown) => console.warn("MacComposerBar: opening Search failed", err));
    } else if (searchBlock === "accountChanged") askAboutOtherAccount();
    else onToggleSearch();
  }, [isSearchOn, onToggleSearch, searchBlock, signIn]);
  useEffect(
    () =>
      registerMacCommands((id) => {
        if (id !== "toggleSearch") return false;
        toggleSearch();
        return true;
      }),
    [toggleSearch],
  );
  const thinkingRef = useRef<MacControlHandle>(null);
  const openThinking = (): void => thinkingRef.current?.openMenu();
  const openModels = (): void => modelRef.current?.openMenu();
  const hasWords = column.width >= CARD.wordsFrom;
  const isArmed = isStopMode || isSendEnabled;
  const isHere = modelName !== null && isLocalModelName(modelName);
  const modelIcon = modelName === APPLE_INTELLIGENCE_MODEL ? Sparkles : isHere ? Laptop : Cloud;
  const thinkItems = useMemo(() => thinkingItems(thinking.options, thinking.level), [thinking.level, thinking.options]);
  return (
        <HStack
          style={{ height: CARD.control.height, marginHorizontal: CARD.bar.side, marginBottom: CARD.bar.bottom, gap: CARD.bar.gap }}
        >
          <MacTabStop stop="attach" onPress={onAttach} radius={CARD.control.radius}>
            <MacIconButton
              icon={Plus}
              glyph={CARD.plus}
              stroke="heavy"
              isRound
              label="Attach files"
              tooltip="Attach files (⇧⌘A)"
              onPress={onAttach}
              testID="composer-attach"
            />
          </MacTabStop>
          {hasWebSearch && model !== null ? (
            <MacTabStop stop="webSearch" onPress={toggleSearch} radius={CARD.control.radius} isDisabled={searchBlock === "cloudOff"}>
              <MacComposerPill
                icon={Globe}
                label="Search"
                accessibilityLabel="Web search"
                tooltip={searchTooltip(searchBlock === "cloudOff", isSearchOn && searchBlock === null)}
                hasWords={hasWords}
                isOn={isSearchOn && searchBlock === null}
                isDisabled={searchBlock === "cloudOff"}
                onPress={toggleSearch}
                testID="composer-web-toggle"
              />
            </MacTabStop>
          ) : null}
          {thinkItems.length > 0 ? (
            <MacTabStop stop="thinking" onPress={openThinking} radius={CARD.control.radius}>
              <MacComposerPill
                ref={thinkingRef}
                icon={Brain}
                label={thinkingLabel(thinking.options, thinking.level)}
                accessibilityLabel={thinkingLabel(thinking.options, thinking.level)}
                tooltip="How much the model thinks first"
                hasWords={hasWords}
                isOn={thinking.level !== null}
                menu={thinkItems}
                onItemPress={(id): void => {
                  const picked = readThinkingItem(id);
                  if (picked !== null) thinking.setLevel(picked.level);
                }}
                testID="composer-think-toggle"
              />
            </MacTabStop>
          ) : null}
          <View className="flex-1" />
          <MacTabStop stop="model" onPress={openModels} radius={CARD.control.radius} style={SHRINK}>
            <MacComposerPill
              ref={modelRef}
              {...(modelName !== null ? { icon: modelIcon } : {})}
              label={modelName === null ? "Choose Model" : formatModelName(modelName)}
              accessibilityLabel={
                modelName === null
                  ? "Choose Model"
                  : `Model: ${formatModelName(modelName)}, runs on ${isHere ? "this Mac" : "Ollama Cloud"}`
              }
              tooltip={modelName === null ? "Choose Model (⇧⌘M)" : isHere ? "Runs on this Mac" : "Runs on Ollama Cloud"}
              isModel
              menu={menu.items}
              onItemPress={menu.onItemPress}
              testID="composer-model"
            />
          </MacTabStop>
          <MacTabStop stop="send" onPress={onSend} radius={CARD.control.radius} isDisabled={!isArmed}>
            <MacControl tooltip={isStopMode ? "Stop (⌘.)" : "Send (Return)"}>
              <MacPressable
                // Without `isDisabled`: the fill and the ink already say so, and it would dim them twice.
                {...(isArmed ? { onPress: onSend } : {})}
                accessibilityState={{ disabled: !isArmed }}
                accessibilityLabel={isStopMode ? "Stop generation" : "Send message"}
                testID="composer-send"
              >
                <View
                  className={isArmed ? "items-center justify-center rounded-full bg-foreground" : "items-center justify-center rounded-full bg-fill-tertiary"}
                  style={{ width: CARD.control.height, height: CARD.control.height }}
                >
                  {isStopMode ? (
                    <View className="bg-mac-composer" style={{ width: CARD.stop.size, height: CARD.stop.size, borderRadius: CARD.stop.radius }} />
                  ) : (
                    <Icon icon={ArrowUp} size={CARD.sendGlyph} stroke="max" color={isArmed ? colors.macComposer : colors.labelTertiary} />
                  )}
                </View>
              </MacPressable>
            </MacControl>
          </MacTabStop>
        </HStack>
  );
}

const SHRINK = { flexShrink: 1 } as const;
