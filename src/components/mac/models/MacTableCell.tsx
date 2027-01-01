// The columns of the two model tables: one box per column, shared by the head and the rows so that they line up.

import React from "react";
import type { ViewStyle } from "react-native";
import { HStack, type HStackJustify } from "@/components/ui/HStack";
import { Text } from "@/components/ui/Text";
import { macModelsTable } from "@/lib/design/tokens/components/macModels";
import type { CloudColumn, LocalColumn } from "@/modules/models/lib/macModelTable";

const { column: width, gap, nameGap, eye } = macModelsTable;

export type MacTableColumn = LocalColumn | CloudColumn;

interface ColumnBox {
  title: string;
  style: ViewStyle;
  justify?: HStackJustify;
}

export const MAC_COLUMNS: Readonly<Record<MacTableColumn, ColumnBox>> = {
  name: { title: "Name", style: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: width.nameMin, gap: nameGap } },
  parameters: { title: "Parameters", style: { width: width.parameters } },
  quantization: { title: "Quantization", style: { width: width.quantization } },
  size: { title: "Size", style: { width: width.size }, justify: "end" },
  memory: { title: "Memory", style: { width: width.memory }, justify: "end" },
  goodFor: { title: "Good For", style: { flexGrow: width.goodForShare, flexShrink: 1, flexBasis: 0 } },
  images: { title: "Images", style: { width: width.images }, justify: "center" },
  context: { title: "Context", style: { width: width.context }, justify: "end" },
  usage: { title: "Usage", style: { width: width.usage, paddingLeft: width.usagePad } },
};

// Without Images between them the eye stands by the name, and Good For would start right against it.
function eyeRoom(columns: readonly MacTableColumn[]): ViewStyle {
  return columns.includes("goodFor") && !columns.includes("images") ? { minWidth: width.nameMin + nameGap + eye } : {};
}

export interface MacTableCellProps {
  column: MacTableColumn;
  columns: readonly MacTableColumn[];
  children?: React.ReactNode;
}

export const MacTableCell = React.forwardRef<React.ComponentRef<typeof HStack>, MacTableCellProps>(
  function MacTableCell({ column, columns, children }, ref): React.ReactElement {
    const { style, justify } = MAC_COLUMNS[column];
    return (
      <HStack
        ref={ref}
        // Kept as a view of its own, so a popover can be hung from it.
        collapsable={false}
        {...(justify !== undefined ? { justify } : {})}
        style={{ gap, ...style, ...(column === "name" ? eyeRoom(columns) : {}) }}
      >
        {children}
      </HStack>
    );
  },
);

export interface MacCellTextProps {
  // A name is in the page's ink; what is said about it is quieter.
  isName?: boolean;
  ink?: string | undefined;
  children: string;
}

export function MacCellText({ isName = false, ink, children }: MacCellTextProps): React.ReactElement {
  return (
    <Text
      numberOfLines={1}
      ellipsizeMode={isName ? "middle" : "tail"}
      tone={isName ? "default" : "muted"}
      className="shrink"
      {...(ink === undefined ? {} : { style: { color: ink } })}
    >
      {children}
    </Text>
  );
}
