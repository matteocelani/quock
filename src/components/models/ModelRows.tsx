// The model picker's rows: a cloud model, and a model on this phone in a search result, in the shared row frame.

import React from "react";
import { StyleSheet, View } from "react-native";
import Check from "lucide-react-native/icons/check";
import Eye from "lucide-react-native/icons/eye";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Pressable } from "@/components/ui/Pressable";
import { Stack } from "@/components/ui/Stack";
import { Tag } from "@/components/ui/Tag";
import { Text } from "@/components/ui/Text";
import { ProviderLogo } from "@/components/models/ProviderLogo";
import { UsageMeter } from "@/components/models/UsageMeter";
import { HAIRLINE_ROOM, useSheetMetrics } from "@/components/models/sheetMetrics";
import { componentLayout, iconSize } from "@/lib/design/tokens";
import { useTextScale } from "@/lib/device/textScale";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { usageLabel } from "@/modules/models/lib/catalog";
import { formatContext, highlightName, type CloudEntry } from "@/modules/models/lib/cloudList";

const MP = componentLayout.modelPicker;

interface NameProps {
  family: string;
  tag: string;
  query: string;
}
function ModelName({ family, tag, query }: NameProps): React.ReactElement {
  const m = useSheetMetrics();
  const { isLarge } = useTextScale();
  return (
    <HStack isWrapping gap={m.nameGap} className="shrink">
      <Text numberOfLines={isLarge ? undefined : 1}>
        {highlightName(family, query).map((segment, index) => (
          <Text key={index} weight={segment.isMatch ? "semibold" : undefined}>
            {segment.text}
          </Text>
        ))}
      </Text>
      {tag ? <Tag label={tag} /> : null}
    </HStack>
  );
}

interface RowFramesProps {
  logo: React.ReactNode;
  isFirst: boolean;
  children: React.ReactNode;
}
// The shared frame of a row: the logo tile, then a text column whose top hairline starts at the text, as in iOS lists.
function RowFrame({ logo, isFirst, children }: RowFramesProps): React.ReactElement {
  const colors = useThemeColors();
  const m = useSheetMetrics();
  const { isLarge } = useTextScale();
  return (
    <HStack gap={m.rowGap} align={isLarge ? "start" : "center"} style={{ paddingLeft: MP.rowPadX }}>
      <View style={{ marginTop: m.rowLogoTop }}>{logo}</View>
      <View
        className="flex-1"
        style={{
          minHeight: m.rowMinHeight,
          paddingTop: m.rowPadTop + (isFirst ? 0 : HAIRLINE_ROOM),
          paddingBottom: m.rowPadBottom,
          paddingRight: MP.rowPadX,
          justifyContent: "center",
          borderTopWidth: isFirst ? 0 : StyleSheet.hairlineWidth,
          borderTopColor: colors.separator,
        }}
      >
        {children}
      </View>
    </HStack>
  );
}

// What VoiceOver reads for a cloud row: the name, then every fact the row draws, then its line.
function spokenRow(entry: CloudEntry): string {
  const name = entry.tag ? `${entry.family} ${entry.tag}` : entry.family;
  return [
    name,
    entry.isPro ? "Pro" : undefined,
    entry.hasVision ? "sees images" : undefined,
    entry.context !== null ? `${formatContext(entry.context)} context` : undefined,
    entry.usage !== null ? usageLabel(entry.usage) : undefined,
    entry.summary,
  ]
    .filter((part) => part !== undefined && part !== "")
    .join(", ");
}

function SelectedCheck(): React.ReactElement {
  return (
    <View style={{ width: iconSize.lg, alignItems: "flex-end" }}>
      <Icon icon={Check} size="lg" tone="accent" stroke="strong" />
    </View>
  );
}

interface CloudRowProps {
  entry: CloudEntry;
  isSelected: boolean;
  isFirst: boolean;
  query?: string;
  onPress: () => void;
}
// Line 1: the name, quiet tags, then the facts on the trailing edge; line 2 runs full width. At accessibility sizes the
// facts drop under the name and are spelled out.
// design: 00-components.html#Components · Models
export function CloudRow({ entry, isSelected, isFirst, query = "", onPress }: CloudRowProps): React.ReactElement {
  const m = useSheetMetrics();
  const { isLarge } = useTextScale();
  const { family, tag } = entry;
  // The facts' 7pt gap is off the space scale: the frames draw it so (a design question, not a new step).
  const facts = (
    <HStack isWrapping={isLarge} style={{ gap: m.factsGap }}>
      {entry.hasVision ? (
        isLarge ? (
          <HStack gap={m.factLabelGap}>
            <Icon icon={Eye} size={m.factIcon} tone="muted" />
            <Text variant="subhead" tone="muted">
              Sees images
            </Text>
          </HStack>
        ) : (
          <Icon icon={Eye} size={m.factIcon} tone="muted" />
        )
      ) : isLarge ? null : (
        <View style={{ width: m.factIcon }} />
      )}
      {entry.context !== null ? (
        <Text
          variant={isLarge ? "subhead" : "caption1"}
          tone="muted"
          style={isLarge ? undefined : { minWidth: MP.contextMinWidth, textAlign: "right" }}
        >
          {formatContext(entry.context)}
        </Text>
      ) : null}
      {entry.usage !== null ? <UsageMeter tier={entry.usage} size={isLarge ? "accessibility" : "regular"} /> : null}
      {isSelected && !isLarge ? <SelectedCheck /> : null}
    </HStack>
  );
  const name = (
    <HStack isWrapping={isLarge} gap={m.nameGap} className={isLarge ? undefined : "flex-1"}>
      <ModelName family={family} tag={tag} query={query} />
      {entry.isPro ? <Tag label="Pro" variant="outline" /> : null}
    </HStack>
  );
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={spokenRow(entry)}
      accessibilityState={{ selected: isSelected }}
      testID={`model-row-${entry.model.name.replace(/:/g, "-")}`}
    >
      <RowFrame isFirst={isFirst} logo={<ProviderLogo provider={entry.provider} size="sm" />}>
        <Stack gap={m.rowBodyGap}>
          {isLarge ? (
            <Stack gap={m.rowBodyGap}>
              {name}
              {facts}
            </Stack>
          ) : (
            <HStack gap={m.nameGap}>
              {name}
              {facts}
            </HStack>
          )}
          {entry.summary ? (
            <Text variant="footnote" tone="muted" numberOfLines={isLarge ? MP.descriptionMaxLines : undefined}>
              {entry.summary}
            </Text>
          ) : null}
        </Stack>
      </RowFrame>
    </Pressable>
  );
}

interface SimpleRowProps {
  family: string;
  tag: string;
  provider: CloudEntry["provider"];
  detail: string | undefined;
  summary: string | undefined;
  isSelected: boolean;
  isFirst: boolean;
  query: string;
  onPress: () => void;
  testID?: string;
}
// A model on this phone, in a search result: its size where the facts would be, and one line about it.
export function LocalSearchRow({
  family,
  tag,
  provider,
  detail,
  summary,
  isSelected,
  isFirst,
  query,
  onPress,
  testID,
}: SimpleRowProps): React.ReactElement {
  const m = useSheetMetrics();
  const name = tag ? `${family} ${tag}` : family;
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={[name, detail, summary].filter((part) => part !== undefined && part !== "").join(", ")}
      accessibilityState={{ selected: isSelected }}
      testID={testID}
    >
      <RowFrame isFirst={isFirst} logo={<ProviderLogo provider={provider} size="sm" />}>
        <Stack gap={m.rowBodyGap}>
          <HStack isWrapping gap={m.nameGap}>
            <HStack gap={m.nameGap} className="flex-1">
              <ModelName family={family} tag={tag} query={query} />
            </HStack>
            <HStack style={{ gap: m.factsGap }}>
              {detail ? (
                <Text variant="caption1" tone="muted">
                  {detail}
                </Text>
              ) : null}
              {isSelected ? <SelectedCheck /> : null}
            </HStack>
          </HStack>
          {summary ? (
            <Text variant="footnote" tone="muted">
              {summary}
            </Text>
          ) : null}
        </Stack>
      </RowFrame>
    </Pressable>
  );
}
