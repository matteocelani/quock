// A state in place of content (empty, failed, unavailable): a quiet tile, a title, a message and its actions, spaced
// for where it is drawn. Every screen, drawer and sheet state goes through it, so the four layouts stay one design.

import React from "react";
import { ScrollView, View } from "react-native";
import { type LucideIcon } from "lucide-react-native";
import { Button } from "@/components/ui/Button";
import { Heading } from "@/components/ui/Heading";
import { Icon } from "@/components/ui/Icon";
import { Stack } from "@/components/ui/Stack";
import { Text, type TextVariant } from "@/components/ui/Text";
import { Tile } from "@/components/ui/Tile";
import { componentLayout } from "@/lib/design/tokens";
import type { SpaceStep } from "@/lib/design/tokens/foundation";
import { useDevice } from "@/lib/device/DeviceProvider";
import { useIsLargeText } from "@/lib/hooks/useIsLargeText";

// screen = the whole page (System) · drawer = the chats list's place · sheet = a sheet's list · inline = in a list's flow.
export type StateLayout = "screen" | "drawer" | "sheet" | "inline";

export interface StateAction {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "plain";
  icon?: LucideIcon;
  testID?: string;
}

export interface StateContent {
  // The quiet tile above the text; a line in a list's flow draws none.
  icon?: LucideIcon;
  // Left out when the message alone says it; the message then reads a step larger (smaller in a list's flow).
  title?: string;
  // The drawer's failures read as title-3, its quieter states as headline.
  isTitleLarge?: boolean;
  // Each entry is its own line: what happened, then what still works.
  message: string | readonly string[];
  actions?: readonly StateAction[];
  testID?: string;
}

export interface StateViewProps extends StateContent {
  layout: StateLayout;
  // Room kept clear at the bottom: the composer under a screen state, the keyboard under a drawer one.
  bottomInset?: number;
}

interface StateMetrics {
  padX: number;
  padTop: number;
  padBottom: number;
  gap: SpaceStep;
  tileGap: number;
  textGap: SpaceStep;
  actionsTop: number;
  actionsGap: SpaceStep;
  icon: number;
}

const S = componentLayout.stateView;

// Fields are read one by one, never spread, so check-tokens still sees a recipe value nothing uses.
function metricsFor(layout: StateLayout, isLone: boolean): StateMetrics {
  switch (layout) {
    case "screen": {
      const r = S.screen;
      return { padX: r.padX, padTop: 0, padBottom: 0, gap: r.gap, tileGap: 0, textGap: r.textGap, actionsTop: r.actionsTop, actionsGap: r.actionsGap, icon: r.icon };
    }
    case "drawer": {
      const r = S.drawer;
      return {
        padX: r.padX,
        padTop: 0,
        padBottom: r.padBottom,
        gap: isLone ? r.lone.gap : r.gap,
        tileGap: 0,
        textGap: r.textGap,
        actionsTop: isLone ? r.lone.actionsTop : r.actionsTop,
        actionsGap: 0,
        icon: r.icon,
      };
    }
    case "sheet": {
      const r = S.sheet;
      return { padX: r.padX, padTop: 0, padBottom: 0, gap: r.gap, tileGap: r.tileGap, textGap: r.textGap, actionsTop: r.actionsTop, actionsGap: r.actionsGap, icon: r.icon };
    }
    case "inline": {
      const r = S.inline;
      return {
        padX: r.padX,
        padTop: isLone ? r.lone.padTop : r.padTop,
        padBottom: isLone ? r.lone.padBottom : r.padBottom,
        gap: r.gap,
        tileGap: 0,
        textGap: r.textGap,
        actionsTop: r.actionsTop,
        actionsGap: 0,
        icon: 0,
      };
    }
  }
}

const TITLE_VARIANT: Record<StateLayout, TextVariant> = { screen: "title3", drawer: "headline", sheet: "headline", inline: "headline" };
const MESSAGE_VARIANT: Record<StateLayout, TextVariant> = { screen: "body", drawer: "subhead", sheet: "subhead", inline: "subhead" };
const LONE_MESSAGE_VARIANT: Record<StateLayout, TextVariant> = { screen: "body", drawer: "body", sheet: "subhead", inline: "footnote" };

function StateTile({ layout, icon, metrics }: { layout: StateLayout; icon: LucideIcon; metrics: StateMetrics }): React.ReactElement {
  const glyph = <Icon icon={icon} size={metrics.icon} stroke="medium" tone="muted" />;
  if (layout === "screen") {
    return (
      <View
        className="items-center justify-center bg-fill-tertiary"
        style={{ width: S.screen.tileSize, height: S.screen.tileSize, borderRadius: S.screen.tileRadius }}
      >
        {glyph}
      </View>
    );
  }
  return (
    <View style={{ marginBottom: metrics.tileGap }}>
      {/* In a sheet the tile sits flat; in the drawer it lifts off the panel. */}
      <Tile size="sm" isRaised hasShadow={layout !== "sheet"}>
        {glyph}
      </Tile>
    </View>
  );
}

function StateButton({ layout, action }: { layout: StateLayout; action: StateAction }): React.ReactElement {
  const variant = action.variant ?? "primary";
  const shared = { variant, onPress: action.onPress, testID: action.testID, ...(action.icon ? { icon: action.icon } : {}) };
  if (layout === "screen") {
    return variant === "plain" ? (
      <Button {...shared} size="md">
        {action.label}
      </Button>
    ) : (
      <Button {...shared} size="lg" paddingX={S.screen.actionPadX}>
        {action.label}
      </Button>
    );
  }
  return (
    <Button {...shared} size={layout === "sheet" ? "lg" : "sm"} isFullWidth={layout === "sheet"}>
      {action.label}
    </Button>
  );
}

export function StateView({
  layout,
  icon,
  title,
  isTitleLarge = false,
  message,
  actions = [],
  bottomInset,
  testID,
}: StateViewProps): React.ReactElement {
  const { insets } = useDevice();
  const isLargeText = useIsLargeText();
  const isLone = title === undefined;
  const m = metricsFor(layout, isLone);
  const lines = typeof message === "string" ? [message] : message;
  const content = (
    <>
      {icon !== undefined && layout !== "inline" ? <StateTile layout={layout} icon={icon} metrics={m} /> : null}
      {/* In a sheet or a list's flow each line centres across the full width; elsewhere the block centres as one. */}
      <Stack align="center" gap={m.textGap} className={layout === "sheet" || layout === "inline" ? "self-stretch" : undefined}>
        {title !== undefined ? (
          <Heading variant={isTitleLarge ? "title3" : TITLE_VARIANT[layout]} weight="semibold" className="text-center">
            {title}
          </Heading>
        ) : null}
        {lines.map((line) => (
          <Text key={line} variant={isLone ? LONE_MESSAGE_VARIANT[layout] : MESSAGE_VARIANT[layout]} tone="muted" className="text-center">
            {line}
          </Text>
        ))}
      </Stack>
      {actions.length > 0 ? (
        // A sheet stacks its actions full width; elsewhere they centre under the text.
        <Stack
          align={layout === "sheet" ? undefined : "center"}
          gap={m.actionsGap}
          className={layout === "sheet" ? "self-stretch" : undefined}
          style={{ marginTop: m.actionsTop }}
        >
          {actions.map((action) => (
            <StateButton key={action.label} layout={layout} action={action} />
          ))}
        </Stack>
      ) : null}
    </>
  );
  if (layout === "screen" || layout === "drawer") {
    const isScreen = layout === "screen";
    return (
      // Centred in its place; at accessibility sizes the group can outgrow it, and then it scrolls (on a screen, starting
      // clear of the header orbs).
      <ScrollView
        className={isScreen ? "absolute" : "flex-1"}
        style={isScreen ? { left: S.screen.insetX, right: S.screen.insetX, top: 0, bottom: bottomInset ?? 0 } : undefined}
        contentContainerStyle={{
          flexGrow: 1,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: m.padX,
          paddingTop: isScreen && isLargeText ? insets.top + componentLayout.floatingHeader.height : m.padTop,
          paddingBottom: isScreen ? m.padBottom : (bottomInset ?? m.padBottom),
          gap: m.gap,
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        testID={testID}
      >
        {content}
      </ScrollView>
    );
  }
  if (layout === "sheet") {
    return (
      <View className="flex-1 justify-center" testID={testID}>
        <Stack align="center" gap={m.gap} style={{ paddingHorizontal: m.padX }}>
          {content}
        </Stack>
      </View>
    );
  }
  return (
    <Stack align="center" gap={m.gap} style={{ paddingTop: m.padTop, paddingBottom: m.padBottom, paddingHorizontal: m.padX }} testID={testID}>
      {content}
    </Stack>
  );
}
