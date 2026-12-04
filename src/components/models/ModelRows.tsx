// The model picker's building blocks: the card of rows, a model row, the "in use" card and the filter chips.

import React from "react";
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Brain from "lucide-react-native/icons/brain";
import Check from "lucide-react-native/icons/check";
import Eye from "lucide-react-native/icons/eye";
import Ruler from "lucide-react-native/icons/ruler";
import { type LucideIcon } from "lucide-react-native";
import { Pressable } from "@/components/ui/Pressable";
import { ProviderLogo } from "@/components/models/ProviderLogo";
import { UsageMeter } from "@/components/models/UsageMeter";
import { componentLayout, modelSheetMetrics, strokeWidth } from "@/lib/design/tokens";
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

// Room a hairline takes in the design's layout beyond its own width: added to the padding beside each border.
export const HAIRLINE_ROOM = componentLayout.modelPicker.hairlineBox - StyleSheet.hairlineWidth;

// Accessibility text sizes (AX1 and up) stack the rows and spell the facts out.
const LARGE_TEXT_SCALE = 1.6;
export function useIsLargeText(): boolean {
  return useWindowDimensions().fontScale >= LARGE_TEXT_SCALE;
}
export function useSheetMetrics(): (typeof modelSheetMetrics)["regular"] {
  return modelSheetMetrics[useIsLargeText() ? "accessibility" : "regular"];
}

// A pinned version beside the name ("31b", "1017"): quiet, never the name's rival.
export function ModelTag({ label, isLarge = false }: { label: string; isLarge?: boolean }): React.ReactElement {
  return (
    <View
      className="rounded-md bg-fill-tertiary items-center justify-center"
      style={{ height: isLarge ? 34 : 20, paddingHorizontal: isLarge ? 9 : 6, borderRadius: isLarge ? 9 : 6 }}
    >
      <Text className="font-sans font-semibold text-caption-1 text-label-secondary">{label}</Text>
    </View>
  );
}

// Plan-gated models: an outlined tag, so it reads as a fact about the model and not as a state.
export function ProTag({ isLarge = false }: { isLarge?: boolean }): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View
      className="items-center justify-center"
      style={{
        height: isLarge ? 34 : 20,
        paddingHorizontal: isLarge ? 9 : 6,
        borderRadius: isLarge ? 9 : 6,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.separatorOpaque,
      }}
    >
      <Text className="font-sans font-semibold text-caption-1 text-label-secondary">Pro</Text>
    </View>
  );
}

interface NameProps {
  family: string;
  tag: string;
  query: string;
  isLarge: boolean;
}
function ModelName({ family, tag, query, isLarge }: NameProps): React.ReactElement {
  return (
    <View className="flex-row flex-wrap items-center shrink" style={{ gap: isLarge ? 8 : 6 }}>
      <Text className="font-sans text-body text-foreground" numberOfLines={isLarge ? undefined : 1}>
        {highlightName(family, query).map((segment, index) => (
          <Text key={index} className={segment.isMatch ? "font-semibold" : undefined}>
            {segment.text}
          </Text>
        ))}
      </Text>
      {tag ? <ModelTag label={tag} isLarge={isLarge} /> : null}
    </View>
  );
}

interface RowFramesProps {
  logo: React.ReactNode;
  isFirst: boolean;
  isLarge: boolean;
  children: React.ReactNode;
}
// The shared frame of a row: the logo tile, then a text column whose top hairline starts at the text, as in iOS lists.
function RowFrame({ logo, isFirst, isLarge, children }: RowFramesProps): React.ReactElement {
  const colors = useThemeColors();
  const m = useSheetMetrics();
  return (
    <View className="flex-row" style={{ gap: m.rowGap, paddingLeft: 14, alignItems: isLarge ? "flex-start" : "center" }}>
      <View style={isLarge ? { marginTop: 16 } : undefined}>{logo}</View>
      <View
        className="flex-1"
        style={{
          minHeight: m.rowMinHeight,
          paddingTop: (isLarge ? 14 : 8) + (isFirst ? 0 : HAIRLINE_ROOM),
          paddingBottom: isLarge ? 16 : 8,
          paddingRight: 14,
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
  const isLarge = useIsLargeText();
  const { family, tag } = entry;
  const label = tag ? `${family} ${tag}` : family;
  const facts = (
    <View className={isLarge ? "flex-row flex-wrap items-center" : "flex-row items-center"} style={{ gap: isLarge ? 16 : 7 }}>
      {entry.hasVision ? (
        isLarge ? (
          <View className="flex-row items-center" style={{ gap: 6 }}>
            <Eye size={24} color={colors.labelSecondary} strokeWidth={strokeWidth.regular} />
            <Text className="font-sans text-subhead text-label-secondary">Sees images</Text>
          </View>
        ) : (
          <Eye size={15} color={colors.labelSecondary} strokeWidth={2} />
        )
      ) : isLarge ? null : (
        <View style={{ width: 15 }} />
      )}
      {entry.context !== null ? (
        <Text
          className={isLarge ? "font-sans text-subhead text-label-secondary" : "font-sans text-caption-1 text-label-secondary"}
          style={isLarge ? undefined : { minWidth: 26, textAlign: "right" }}
        >
          {formatContext(entry.context)}
        </Text>
      ) : null}
      {entry.usage !== null ? <UsageMeter tier={entry.usage} size={isLarge ? "accessibility" : "regular"} /> : null}
      {isSelected && !isLarge ? (
        <View style={{ width: 18, alignItems: "flex-end" }}>
          <Check size={18} color={colors.primary} strokeWidth={2.6} />
        </View>
      ) : null}
    </View>
  );
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      accessibilityState={{ selected: isSelected }}
      testID={`model-row-${entry.model.name.replace(/:/g, "-")}`}
    >
      <RowFrame
        isFirst={isFirst}
        isLarge={isLarge}
        logo={
          <ProviderLogo
            provider={entry.provider}
            size="sm"
            {...(isLarge ? { tile: 46, radius: 13, mark: 28 } : {})}
          />
        }
      >
        <View style={{ gap: isLarge ? 4 : 2 }}>
          <View className={isLarge ? "" : "flex-row items-center"} style={{ gap: 6 }}>
            <View className={isLarge ? "flex-row flex-wrap items-center" : "flex-row items-center flex-1"} style={{ gap: isLarge ? 8 : 6 }}>
              <ModelName family={family} tag={tag} query={query} isLarge={isLarge} />
              {entry.isPro ? <ProTag isLarge={isLarge} /> : null}
            </View>
            {isLarge ? <View style={{ marginTop: 4 }}>{facts}</View> : facts}
          </View>
          {entry.summary ? (
            <Text
              className="font-sans text-footnote text-label-secondary"
              numberOfLines={isLarge ? componentLayout.modelPicker.descriptionMaxLines : undefined}
            >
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
  const colors = useThemeColors();
  const isLarge = useIsLargeText();
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={tag ? `${family} ${tag}` : family}
      accessibilityState={{ selected: isSelected }}
      testID={testID}
    >
      <RowFrame isFirst={isFirst} isLarge={isLarge} logo={<ProviderLogo provider={provider} size="sm" />}>
        <View style={{ gap: 2 }}>
          <View className="flex-row items-center" style={{ gap: 6 }}>
            <View className="flex-row items-center flex-1" style={{ gap: 6 }}>
              <ModelName family={family} tag={tag} query={query} isLarge={isLarge} />
            </View>
            <View className="flex-row items-center" style={{ gap: 7 }}>
              {detail ? <Text className="font-sans text-caption-1 text-label-secondary">{detail}</Text> : null}
              {isSelected ? <Check size={18} color={colors.primary} strokeWidth={2.6} /> : null}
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
export function ModelCard({ children, testID }: ModelCardProps): React.ReactElement {
  const colors = useThemeColors();
  return (
    <View
      className="bg-surface-raised-card overflow-hidden"
      style={{
        borderRadius: componentLayout.modelPicker.cardRadius,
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
export function ModelSection({ title, trailing, children, testID }: ModelSectionProps): React.ReactElement {
  const m = useSheetMetrics();
  return (
    <View style={{ gap: m.sectionGap }} testID={testID}>
      <View className="flex-row items-center justify-between" style={{ paddingHorizontal: 16 }}>
        <Text className="font-sans font-semibold text-footnote uppercase text-label-secondary" style={{ letterSpacing: 0.2 }}>
          {title}
        </Text>
        {trailing ? (
          <Text className="font-sans font-semibold text-footnote uppercase text-label-secondary" style={{ letterSpacing: 0.2 }}>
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
      style={{ height: m.capabilityHeight, paddingHorizontal: m.capabilityPadX, gap: isLarge ? 8 : 4 }}
    >
      {Icon ? <Icon size={m.capabilityIcon} color={colors.foreground} strokeWidth={2.2} /> : null}
      {tier ? <UsageMeter tier={tier} size={isLarge ? "large" : "regular"} /> : null}
      <Text
        className="font-sans font-semibold text-footnote text-foreground"
        style={isLarge ? undefined : { letterSpacing: componentLayout.modelPicker.capabilityTracking }}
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
  const isLarge = useIsLargeText();
  const description = modelDescription(entry.model.name) ?? entry.model.description;
  const provider = entry.provider?.label;
  return (
    <ModelCard testID="model-in-use">
      <View style={{ padding: m.inUsePad, gap: m.inUseGap }}>
        <View className="flex-row items-center" style={{ gap: 14 }}>
          <ProviderLogo
            provider={entry.provider}
            size="xl"
            mark={m.inUseMark}
          />
          <View className="flex-1" style={{ gap: 2 }}>
            <Text className="font-sans font-semibold text-caption-1 text-label-secondary" style={{ letterSpacing: 0.3 }}>
              {provider ? `${label} · ${provider}`.toUpperCase() : label.toUpperCase()}
            </Text>
            <Text className="font-sans font-bold text-title-2 text-foreground" style={{ letterSpacing: -0.4 }}>
              {entry.tag ? `${entry.family}:${entry.tag}` : entry.family}
            </Text>
          </View>
        </View>
        {description ? <Text className="font-sans text-subhead text-label-secondary">{description}</Text> : null}
        <View className="flex-row flex-wrap" style={{ gap: isLarge ? 8 : 6, marginTop: 2 }}>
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
  filter: CloudFilter;
  count: number;
  isOn: boolean;
  onPress: () => void;
}
function FilterChip({ filter, count, isOn, onPress }: FilterChipProps): React.ReactElement {
  const colors = useThemeColors();
  const m = useSheetMetrics();
  const ink = isOn ? colors.primaryForeground : colors.foreground;
  const Icon = filter === "vision" ? Eye : Ruler;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="switch"
      accessibilityState={{ checked: isOn }}
      accessibilityLabel={FILTER_LABELS[filter]}
      testID={`model-filter-${filter}`}
    >
      <View
        className="flex-row items-center rounded-full"
        style={{
          height: m.filterHeight,
          paddingHorizontal: m.filterPadX,
          gap: m.filterGap >= 10 ? 8 : 6,
          backgroundColor: isOn ? colors.primary : colors.fillTertiary,
        }}
      >
        {isOn ? (
          <Check size={m.filterIcon} color={ink} strokeWidth={2.6} />
        ) : filter === "usage" ? (
          <UsageMeter tier={LOWER_USAGE_MAX_TIER} />
        ) : (
          <Icon size={m.filterIcon} color={ink} strokeWidth={2.2} />
        )}
        <Text className="font-sans font-medium text-subhead" style={{ color: ink }}>
          {FILTER_LABELS[filter]}
        </Text>
        <Text className="font-sans text-subhead" style={{ color: isOn ? ink : colors.labelSecondary, opacity: isOn ? 0.75 : 1 }}>
          {count}
        </Text>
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
  const ordered = [...CLOUD_FILTERS.filter((f) => active.includes(f)), ...CLOUD_FILTERS.filter((f) => !active.includes(f))];
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -16, flexGrow: 0 }}
      contentContainerStyle={{ paddingHorizontal: 16, gap: m.filterGap }}
    >
      {ordered.map((f) => (
        <FilterChip key={f} filter={f} count={counts[f]} isOn={active.includes(f)} onPress={(): void => onToggle(f)} />
      ))}
    </ScrollView>
  );
}
