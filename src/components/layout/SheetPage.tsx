// The inside of a sheet: a pinned header, then a body that scrolls under it and fades into the card at its edges.
// Where the sheet sits (a bottom sheet, a centred modal) is its presenter's business; this is only the page.

import React, { useContext, useRef, type ReactNode } from "react";
import { ScrollView, type StyleProp, type ViewStyle } from "react-native";
import { SheetBottomInsetContext } from "@/components/layout/presentation";
import { SheetPageFrame } from "@/components/layout/SheetPageFrame";
import { componentLayout } from "@/lib/design/tokens";
import type { SpaceStep } from "@/lib/design/tokens/foundation";

export interface SheetPageProps {
  // Pinned above the body: the sheet head, then any controls (tabs, search); each child sits `gap` from the next.
  header: ReactNode;
  children: ReactNode;
  gap: SpaceStep;
  // The body's own layout (bottom room, gaps); side padding is built in.
  contentStyle?: StyleProp<ViewStyle>;
  // Classes for the same body, such as `grow` for a state centred in the room left.
  contentClassName?: string;
  // A centred state sits in the room above the home indicator: the body's bottom pads by the inset instead.
  isBottomInsetPadded?: boolean;
  // The card's colour the body fades into at its edges; no fades when absent.
  fadeColor?: string;
  // Previews only: opens scrolled to the end, or this far.
  startsScrolled?: "end" | number;
  testID?: string;
}

export function SheetPage({
  header,
  children,
  gap,
  contentStyle,
  contentClassName,
  isBottomInsetPadded = false,
  fadeColor,
  startsScrolled,
  testID,
}: SheetPageProps): React.ReactElement {
  const bottomInset = useContext(SheetBottomInsetContext);
  const scrollRef = useRef<ScrollView>(null);
  return (
    <SheetPageFrame
      header={header}
      gap={gap}
      fadeColor={fadeColor}
      isInitiallyScrolled={startsScrolled !== undefined}
    >
      {(scroll) => (
        <ScrollView
          ref={scrollRef}
          className="flex-1"
          {...(typeof startsScrolled === "number" ? { contentOffset: { x: 0, y: startsScrolled } } : {})}
          onContentSizeChange={(): void => {
            if (startsScrolled === "end") scrollRef.current?.scrollToEnd({ animated: false });
          }}
          contentContainerStyle={[
            { paddingHorizontal: componentLayout.listSection.insetX },
            contentStyle,
            isBottomInsetPadded ? { paddingBottom: bottomInset } : null,
          ]}
          {...(contentClassName !== undefined ? { contentContainerClassName: contentClassName } : {})}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          {...scroll}
          testID={testID}
        >
          {children}
        </ScrollView>
      )}
    </SheetPageFrame>
  );
}
