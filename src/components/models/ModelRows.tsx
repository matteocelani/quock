// The model picker's rows: a cloud model, and a model on this phone in a search result, in the shared row frame.

import React from "react";
import { View } from "react-native";
import { shallow } from "zustand/shallow";
import Check from "lucide-react-native/icons/check";
import Eye from "lucide-react-native/icons/eye";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Stack } from "@/components/ui/Stack";
import { Tag } from "@/components/ui/Tag";
import { Text } from "@/components/ui/Text";
import { ProviderLogo } from "@/components/models/ProviderLogo";
import { UsageMeter } from "@/components/models/UsageMeter";
import { RowFrame } from "@/components/patterns/RowFrame";
import { useSheetMetrics } from "@/lib/design/sheetMetrics";
import { componentLayout } from "@/lib/design/tokens";
import { useTextScale } from "@/lib/device/textScale";
import type { CloudModel } from "@/modules/models/api/models";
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
    // The name gives way, never the tag: a wrapping row dropped the tag to its own line when the name ran long. At
    // accessibility sizes the name wraps on its own lines instead of truncating, still beside the tag.
    <HStack align={isLarge ? "start" : "center"} gap={m.nameGap} className="shrink">
      <Text numberOfLines={isLarge ? undefined : 1} className="shrink">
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

// Only local search rows draw the check: the cloud list gives the model in use its own row.
interface SelectedCheckProps {
  isSelected: boolean;
}
function SelectedCheck({ isSelected }: SelectedCheckProps): React.ReactElement | null {
  return isSelected ? <Icon icon={Check} size="lg" tone="accent" stroke="strong" /> : null;
}

interface CloudRowProps {
  entry: CloudEntry;
  isSelected: boolean;
  isFirst: boolean;
  query?: string;
  onPick: (model: CloudModel) => void;
}
// Every answer about one model rebuilds all the entries, so a row holds on what its entry says, not on the object.
function isSameCloudRow(
  { entry, ...prev }: CloudRowProps,
  { entry: nextEntry, ...next }: CloudRowProps,
): boolean {
  return shallow(entry, nextEntry) && shallow(prev, next);
}

// Line 1: the name, quiet tags, then the facts on the trailing edge; line 2 runs full width. At accessibility sizes the
// facts drop under the name and are spelled out.
// design: 00-components.html#Components · Models
export const CloudRow = React.memo(function CloudRow({
  entry,
  isSelected,
  isFirst,
  query = "",
  onPick,
}: CloudRowProps): React.ReactElement {
  const m = useSheetMetrics();
  const { isLarge } = useTextScale();
  const { family, tag } = entry;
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
          className={isLarge ? undefined : "text-right"}
          style={isLarge ? undefined : { minWidth: MP.contextMinWidth }}
        >
          {formatContext(entry.context)}
        </Text>
      ) : null}
      {entry.usage !== null ? <UsageMeter tier={entry.usage} /> : null}
    </HStack>
  );
  const name = (
    <HStack isWrapping={isLarge} gap={m.nameGap} className={isLarge ? undefined : "flex-1"}>
      <ModelName family={family} tag={tag} query={query} />
      {entry.isPro ? <Tag label="Pro" variant="outline" /> : null}
    </HStack>
  );
  return (
    <RowFrame
      preset="model"
      leading={<ProviderLogo provider={entry.provider} size="sm" />}
      body={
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
      }
      separator={isFirst ? "none" : "inset-to-text"}
      isSelected={isSelected}
      onPress={(): void => onPick(entry.model)}
      accessibilityLabel={spokenRow(entry)}
      testID={`model-row-${entry.model.name.replace(/:/g, "-")}`}
    />
  );
}, isSameCloudRow);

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
    <RowFrame
      preset="model"
      leading={<ProviderLogo provider={provider} size="sm" />}
      body={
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
              <SelectedCheck isSelected={isSelected} />
            </HStack>
          </HStack>
          {summary ? (
            <Text variant="footnote" tone="muted">
              {summary}
            </Text>
          ) : null}
        </Stack>
      }
      separator={isFirst ? "none" : "inset-to-text"}
      isSelected={isSelected}
      onPress={onPress}
      accessibilityLabel={[name, detail, summary].filter((part) => part !== undefined && part !== "").join(", ")}
      testID={testID}
    />
  );
}
