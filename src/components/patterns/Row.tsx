// Row presets over ListRow, so a screen names the kind of row instead of its geometry. list = a grouped list's row
// (inside a Section) · card = one row on its own raised card · inset = a sheet's row at its 14pt inset · fact = a row
// stating one fact over its line (How it works) · notice = .q-notice.

import { type LucideIcon } from "lucide-react-native";
import React from "react";
import { View } from "react-native";
import { ListRow, type ListRowProps } from "@/components/patterns/ListRow";
import { Section } from "@/components/patterns/Section";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Text } from "@/components/ui/Text";
import { componentLayout } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

export type RowPreset = "list" | "card" | "inset" | "fact" | "notice";

type RowContent = Omit<ListRowProps, "minHeight" | "padY" | "padLeft" | "bodyGap" | "titleVariant">;

export interface RowProps extends RowContent {
  preset?: RowPreset;
  // A list row's tier: sm a one-line fact row (Memory), md the 52pt settings row, lg a row whose subtitle runs several
  // lines (Text Actions). A card row takes sm or md: md leads a list (Get more models), sm follows results.
  size?: "sm" | "md" | "lg";
}

const R = componentLayout.row;

export function Row({ preset = "list", size = "md", ...content }: RowProps): React.ReactElement {
  if (preset === "notice") return <NoticeBody icon={content.icon} label={content.label} testID={content.testID} accessibilityLabel={content.accessibilityLabel} />;
  if (preset === "card") {
    const card = R.card[size === "sm" ? "sm" : "md"];
    return (
      <Section isRaised hasSeparators={false}>
        <ListRow
          subtitleLines={1}
          {...content}
          titleVariant={size === "sm" ? "body" : "headline"}
          bodyGap={R.lineGap}
          minHeight={card.minHeight}
          padY={card.padY}
          padLeft={R.sheetInsetX}
        />
      </Section>
    );
  }
  if (preset === "inset") return <ListRow {...content} padLeft={R.sheetInsetX} />;
  if (preset === "fact") return <ListRow {...content} titleVariant="subhead" bodyGap={R.lineGap} minHeight={R.fact.minHeight} />;
  if (size === "sm") return <ListRow {...content} minHeight={R.list.sm.minHeight} />;
  if (size === "lg") return <ListRow {...content} padY={R.list.lg.padY} bodyGap={R.list.lg.bodyGap} />;
  return <ListRow {...content} />;
}

interface NoticeBodyProps {
  icon?: LucideIcon;
  label: string;
  testID?: string;
  accessibilityLabel?: string;
}

// Its own rounded surface, the glyph bare in secondary label and the text as a wrapping subhead; not pressable and not
// inside a Section.
function NoticeBody({ icon, label, testID, accessibilityLabel }: NoticeBodyProps): React.ReactElement {
  const colors = useThemeColors();
  const N = componentLayout.notice;
  const L = componentLayout.listSection;
  return (
    <HStack
      align="start"
      className="bg-card"
      style={{
        gap: N.body.glyphGap,
        paddingVertical: N.body.padY,
        paddingLeft: N.body.padLeft,
        paddingRight: N.body.padRight,
        borderRadius: N.radius,
        borderWidth: L.stroke,
        borderColor: colors.separator,
      }}
      accessible
      accessibilityLabel={accessibilityLabel ?? label}
      testID={testID}
    >
      {icon ? (
        <View style={{ paddingTop: L.noticeGlyphTop }}>
          <Icon icon={icon} size={L.noticeGlyph} stroke="row" tone="muted" />
        </View>
      ) : null}
      <Text variant="subhead" tone="muted" className="flex-1">
        {label}
      </Text>
    </HStack>
  );
}
