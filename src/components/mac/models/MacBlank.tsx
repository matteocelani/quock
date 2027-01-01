// A view with nothing to list: what is missing, and the one way on, in the middle of the room it has.

import React from "react";
import { View } from "react-native";
import { MacButton } from "@/components/mac/MacButton";
import { Icon, type IconProps } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { Stack } from "@/components/ui/Stack";
import { Text } from "@/components/ui/Text";
import { macWindow } from "@/lib/design/tokens/components/mac";
import { macBlank } from "@/lib/design/tokens/components/macModels";
import type { Blank, BlankAction } from "@/modules/models/lib/macModelStates";

export interface MacBlankProps {
  icon: IconProps["icon"];
  blank: Blank;
  onAction: (action: BlankAction) => void;
  // Something already stands between it and the toolbar.
  isUnderContent?: boolean;
}

export function MacBlank({ icon, blank, onAction, isUnderContent = false }: MacBlankProps): React.ReactElement {
  const { title, text, isBusy = false, button, link } = blank;
  return (
    <View
      className="flex-1 items-center justify-center"
      style={{ paddingTop: isUnderContent ? 0 : macWindow.toolbarHeight, paddingBottom: macBlank.bottom }}
    >
      <View style={{ marginBottom: macBlank.glyphGap }}>
        {isBusy ? (
          <Spinner />
        ) : (
          <View style={{ opacity: macBlank.glyphOpacity }}>
            <Icon icon={icon} size={macBlank.glyph} stroke="medium" />
          </View>
        )}
      </View>
      <Text variant="title2" weight="semibold" className="text-center">
        {title}
      </Text>
      {text !== undefined ? (
        <Text tone="muted" className="text-center" style={{ marginTop: macBlank.textGap, maxWidth: macBlank.maxWidth }}>
          {text}
        </Text>
      ) : null}
      {button !== undefined || link !== undefined ? (
        <Stack align="center" style={{ marginTop: macBlank.actionsTop, gap: macBlank.actionsGap }}>
          {button !== undefined ? (
            <MacButton variant="primary" size="lg" label={button.label} onPress={(): void => onAction(button.action)} />
          ) : null}
          {link !== undefined ? (
            <MacButton variant="link" label={link.label} onPress={(): void => onAction(link.action)} />
          ) : null}
        </Stack>
      ) : null}
    </View>
  );
}
