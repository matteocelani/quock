// The model picker's building blocks: the card of rows, a model row, the "in use" card and the filter chips.

import React from "react";
import { ScrollView, StyleSheet, Text, View, type ViewStyle } from "react-native";
import Brain from "lucide-react-native/icons/brain";
import Check from "lucide-react-native/icons/check";
import Eye from "lucide-react-native/icons/eye";
import Ruler from "lucide-react-native/icons/ruler";
import { type LucideIcon } from "lucide-react-native";
import { Pressable } from "@/components/ui/Pressable";
import { ProviderLogo } from "@/components/models/ProviderLogo";
import { UsageMeter } from "@/components/models/UsageMeter";
import { componentLayout, iconSize, modelSheetMetrics, strokeWidth } from "@/lib/design/tokens";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { modelDescription, usageLabel } from "@/modules/models/lib/catalog";
import {
  CLOUD_FILTERS,
  formatContext,
  highlightName,
  type CloudEntry,
  type CloudFilter,
} from "@/modules/models/lib/cloudList";
import { LOWER_USAGE_MAX_TIER } from "@/modules/models/lib/cloudList";

const MP = componentLayout.modelPicker;

// Room a hairline takes in the design's layout beyond its own width: added to the padding beside each border.
export const HAIRLINE_ROOM = MP.hairlineBox - StyleSheet.hairlineWidth;

// A padded card's insets as the frames measure them: the content starts its top padding from the card's outer edge,
// and the bottom keeps a full point for the outline on top of its padding.
export function cardPadding(top: number, x: number, bottom: number): ViewStyle {
  return {
    paddingTop: top - StyleSheet.hairlineWidth,
    paddingBottom: bottom + HAIRLINE_ROOM + MP.hairlineBox,
    paddingHorizontal: x + HAIRLINE_ROOM,
  };
}

// The two tiers the sheet draws: the regular one, and the one accessibility text sizes (AX1 and up) stack and spell out.
export function useSheetMetrics(): (typeof modelSheetMetrics)["regular"] {
  return modelSheetMetrics[useIsLargeText() ? "accessibility" : "regular"];
}

// A pinned version beside the name ("31b", "1017"), or the outlined Pro of a plan-gated model: quiet, never the name's
// rival. Its height is a minimum, so a large text size grows it rather than clipping the label.
export function ModelTag({ label, isOutlined = false }: { label: string; isOutlined?: boolean }): React.ReactElement {
  const colors = useThemeColors();
  const m = useSheetMetrics();
  return (
    <View
      className={isOutlined ? "items-center justify-center" : "items-center justify-center bg-fill-tertiary"}
      style={{
        minHeight: m.tagHeight,
        paddingHorizontal: m.tagPadX,
        borderRadius: m.tagRadius,
        ...(isOutlined ? { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.separatorOpaque } : {}),
      }}
    >
      <Text className="font-sans font-semibold text-caption-1 text-label-secondary">{label}</Text>
    </View>
  );
}

interface NameProps {
  family: string;
  tag: string;
  query: string;
}
function ModelName({ family, tag, query }: NameProps): React.ReactElement {
  const m = useSheetMetrics();
  const isLarge = useIsLargeText();
  return (
    <View className="flex-row flex-wrap items-center shrink" style={{ gap: m.nameGap }}>
      <Text className="font-sans text-body text-foreground" numberOfLines={isLarge ? undefined : 1}>
        {highlightName(family, query).map((segment, index) => (
          <Text key={index} className={segment.isMatch ? "font-semibold" : undefined}>
            {segment.text}
          </Text>
        ))}
      </Text>
      {tag ? <ModelTag label={tag} /> : null}
    </View>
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
  const isLarge = useIsLargeText();
  return (
    <View className="flex-row" style={{ gap: m.rowGap, paddingLeft: MP.rowPadX, alignItems: isLarge ? "flex-start" : "center" }}>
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
    </View>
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
  const colors = useThemeColors();
  return (
    <View style={{ width: iconSize.lg, alignItems: "flex-end" }}>
      <Check size={iconSize.lg} color={colors.primary} strokeWidth={strokeWidth.strong} />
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
  const colors = useThemeColors();
  const m = useSheetMetrics();
  const isLarge = useIsLargeText();
  const { family, tag } = entry;
  const facts = (
    <View className={isLarge ? "flex-row flex-wrap items-center" : "flex-row items-center"} style={{ gap: m.factsGap }}>
      {entry.hasVision ? (
        isLarge ? (
          <View className="flex-row items-center" style={{ gap: m.factLabelGap }}>
            <Eye size={m.factIcon} color={colors.labelSecondary} strokeWidth={strokeWidth.bold} />
            <Text className="font-sans text-subhead text-label-secondary">Sees images</Text>
          </View>
        ) : (
          <Eye size={m.factIcon} color={colors.labelSecondary} strokeWidth={strokeWidth.bold} />
        )
      ) : isLarge ? null : (
        <View style={{ width: m.factIcon }} />
      )}
      {entry.context !== null ? (
        <Text
          className={isLarge ? "font-sans text-subhead text-label-secondary" : "font-sans text-caption-1 text-label-secondary text-right"}
          style={isLarge ? undefined : { minWidth: MP.contextMinWidth }}
        >
          {formatContext(entry.context)}
        </Text>
      ) : null}
      {entry.usage !== null ? <UsageMeter tier={entry.usage} size={isLarge ? "accessibility" : "regular"} /> : null}
      {isSelected && !isLarge ? <SelectedCheck /> : null}
    </View>
  );
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={spokenRow(entry)}
      accessibilityState={{ selected: isSelected }}
      testID={`model-row-${entry.model.name.replace(/:/g, "-")}`}
    >
      <RowFrame isFirst={isFirst} logo={<ProviderLogo provider={entry.provider} size="sm" />}>
        <View style={{ gap: m.rowBodyGap }}>
          <View className={isLarge ? "" : "flex-row items-center"} style={{ gap: isLarge ? m.rowBodyGap : m.nameGap }}>
            <View className={isLarge ? "flex-row flex-wrap items-center" : "flex-row items-center flex-1"} style={{ gap: m.nameGap }}>
              <ModelName family={family} tag={tag} query={query} />
              {entry.isPro ? <ModelTag label="Pro" isOutlined /> : null}
            </View>
            {facts}
          </View>
          {entry.summary ? (
            <Text className="font-sans text-footnote text-label-secondary" numberOfLines={isLarge ? MP.descriptionMaxLines : undefined}>
              {entry.summary}
            </Text>
          ) : null}
        </View>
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
        <View style={{ gap: m.rowBodyGap }}>
          <View className="flex-row flex-wrap items-center" style={{ gap: m.nameGap }}>
            <View className="flex-row items-center flex-1" style={{ gap: m.nameGap }}>
              <ModelName family={family} tag={tag} query={query} />
            </View>
            <View className="flex-row items-center" style={{ gap: m.factsGap }}>
              {detail ? <Text className="font-sans text-caption-1 text-label-secondary">{detail}</Text> : null}
              {isSelected ? <SelectedCheck /> : null}
            </View>
          </View>
          {summary ? <Text className="font-sans text-footnote text-label-secondary">{summary}</Text> : null}
        </View>
      </RowFrame>
    </Pressable>
  );
}

interface ModelCardProps {
  children: React.ReactNode;
  testID?: string;
}
// TODO(redesign): becomes `Section isRaised hasSeparators={false}` once the primitives lane lands it on feat/redesign.
export function ModelCard({ children, testID }: ModelCardProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View
      className="bg-surface-raised-card overflow-hidden"
      style={{
        borderRadius: MP.cardRadius,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.separator,
        padding: HAIRLINE_ROOM,
      }}
      testID={testID}
    >
      {children}
    </View>
  );
}

interface ModelSectionProps {
  title: string;
  // Right-aligned beside the title ("41.2 GB free").
  trailing?: string;
  children: React.ReactNode;
  testID?: string;
}
// TODO(redesign): becomes `Section` (label, labelAside) once the primitives lane lands its raised card on feat/redesign.
export function ModelSection({ title, trailing, children, testID }: ModelSectionProps): React.ReactElement {
  const m = useSheetMetrics();
  const tracking = { letterSpacing: componentLayout.listSection.labelTracking };
  return (
    <View style={{ gap: m.sectionGap }} testID={testID}>
      <View className="flex-row flex-wrap items-center justify-between" style={{ paddingHorizontal: componentLayout.listSection.insetX }}>
        <Text className="font-sans font-semibold text-footnote uppercase text-label-secondary" style={tracking} accessibilityRole="header">
          {title}
        </Text>
        {trailing ? (
          <Text className="font-sans font-semibold text-footnote uppercase text-label-secondary" style={tracking}>
            {trailing}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

interface FactChipProps {
  icon?: LucideIcon;
  tier?: CloudEntry["usage"];
  label: string;
}
function FactChip({ icon: Icon, tier, label }: FactChipProps): React.ReactElement {
  const colors = useThemeColors();
  const m = useSheetMetrics();
  const isLarge = useIsLargeText();
  return (
    <View
      className="flex-row items-center rounded-full bg-fill-tertiary"
      style={{ minHeight: m.capabilityHeight, paddingHorizontal: m.capabilityPadX, gap: m.capabilityGap }}
    >
      {Icon ? <Icon size={m.capabilityIcon} color={colors.foreground} strokeWidth={strokeWidth.heavy} /> : null}
      {tier ? <UsageMeter tier={tier} size={isLarge ? "large" : "regular"} /> : null}
      <Text
        className="font-sans font-semibold text-footnote text-foreground"
        style={isLarge ? undefined : { letterSpacing: MP.capabilityTracking }}
      >
        {label}
      </Text>
    </View>
  );
}

interface InUseCardProps {
  entry: CloudEntry;
  // "In use" in a chat's picker; "Default" when the picker edits the default model.
  label: string;
}
export function InUseCard({ entry, label }: InUseCardProps): React.ReactElement {
  const m = useSheetMetrics();
  const description = modelDescription(entry.model.name) ?? entry.model.description;
  const provider = entry.provider?.label;
  const name = entry.tag ? `${entry.family}:${entry.tag}` : entry.family;
  return (
    <ModelCard testID="model-in-use">
      <View style={{ padding: m.inUsePad, gap: m.inUseGap }}>
        <View className="flex-row items-center" style={{ gap: MP.inUse.logoGap }} accessible accessibilityRole="header">
          <ProviderLogo provider={entry.provider} size="xl" />
          <View className="flex-1" style={{ gap: MP.inUse.textGap }}>
            <Text className="font-sans font-semibold text-caption-1 text-label-secondary" style={{ letterSpacing: MP.inUse.labelTracking }}>
              {provider ? `${label} · ${provider}`.toUpperCase() : label.toUpperCase()}
            </Text>
            <Text className="font-sans font-bold text-title-2 text-foreground" style={{ letterSpacing: MP.inUse.titleTracking }}>
              {name}
            </Text>
          </View>
        </View>
        {description ? <Text className="font-sans text-subhead text-label-secondary">{description}</Text> : null}
        <View className="flex-row flex-wrap" style={{ gap: m.capabilityRowGap, marginTop: MP.inUse.chipsTop }}>
          {entry.hasVision ? <FactChip icon={Eye} label="Sees images" /> : null}
          {entry.isThinking ? <FactChip icon={Brain} label="Thinking" /> : null}
          {entry.context !== null ? <FactChip icon={Ruler} label={`${formatContext(entry.context)} context`} /> : null}
          {entry.usage !== null ? <FactChip tier={entry.usage} label={usageLabel(entry.usage)} /> : null}
        </View>
      </View>
    </ModelCard>
  );
}

const FILTER_LABELS: Record<CloudFilter, string> = {
  vision: "Sees images",
  context: "1M context",
  usage: "Lower usage",
};
export function filterLabel(filter: CloudFilter): string {
  return FILTER_LABELS[filter];
}

interface FilterChipProps {
  label: string;
  // The glyph while off; a chip that is on always shows a check.
  icon?: LucideIcon;
  leading?: React.ReactNode;
  count?: number;
  isOn: boolean;
  onPress: () => void;
  testID?: string;
}
// A toggle chip (.q-filter-chip): the cloud list's filters, and "Fits this iPhone" in Get More Models.
export function FilterChip({ label, icon: Icon, leading, count, isOn, onPress, testID }: FilterChipProps): React.ReactElement {
  const colors = useThemeColors();
  const m = useSheetMetrics();
  const ink = isOn ? colors.primaryForeground : colors.foreground;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="switch"
      accessibilityState={{ checked: isOn }}
      accessibilityLabel={count === undefined ? label : `${label}, ${count}`}
      testID={testID}
    >
      <View
        className={isOn ? "flex-row items-center rounded-full bg-primary" : "flex-row items-center rounded-full bg-fill-tertiary"}
        style={{ minHeight: m.filterHeight, paddingHorizontal: m.filterPadX, gap: m.filterInnerGap }}
      >
        {isOn ? (
          <Check size={m.filterIcon} color={ink} strokeWidth={strokeWidth.strong} />
        ) : (
          leading ?? (Icon ? <Icon size={m.filterIcon} color={ink} strokeWidth={strokeWidth.heavy} /> : null)
        )}
        <Text className="font-sans font-medium text-subhead" style={{ color: ink }}>
          {label}
        </Text>
        {count !== undefined ? (
          <Text
            className={isOn ? "font-sans text-subhead text-primary-foreground" : "font-sans text-subhead text-label-secondary"}
            style={isOn ? { opacity: MP.filterCountOnOpacity } : undefined}
          >
            {count}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

interface FilterRowProps {
  active: readonly CloudFilter[];
  counts: Record<CloudFilter, number>;
  onToggle: (filter: CloudFilter) => void;
}
// Chips that are on move to the leading edge, the rest follow; the row scrolls sideways and bleeds to the sheet edge.
export function FilterRow({ active, counts, onToggle }: FilterRowProps): React.ReactElement {
  const m = useSheetMetrics();
  const inset = componentLayout.listSection.insetX;
  const ordered = [...CLOUD_FILTERS.filter((f) => active.includes(f)), ...CLOUD_FILTERS.filter((f) => !active.includes(f))];
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -inset, flexGrow: 0 }}
      contentContainerStyle={{ paddingHorizontal: inset, gap: m.filterGap }}
    >
      {ordered.map((f) => (
        <FilterChip
          key={f}
          label={FILTER_LABELS[f]}
          icon={f === "vision" ? Eye : Ruler}
          {...(f === "usage" ? { leading: <UsageMeter tier={LOWER_USAGE_MAX_TIER} /> } : {})}
          count={counts[f]}
          isOn={active.includes(f)}
          onPress={(): void => onToggle(f)}
          testID={`model-filter-${f}`}
        />
      ))}
    </ScrollView>
  );
}
