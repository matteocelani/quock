import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import React from "react";
import { View } from "react-native";
import { MAC_COLUMNS, MacTableCell, type MacTableColumn } from "@/components/mac/models/MacTableCell";
import { MacPressable } from "@/components/mac/MacPressable";
import { HStack } from "@/components/ui/HStack";
import { Icon } from "@/components/ui/Icon";
import { Text } from "@/components/ui/Text";
import { macModelsTable } from "@/lib/design/tokens/components/macModels";
import type { TableSort } from "@/modules/models/lib/macModelTable";
import { macWindow } from "@/lib/design/tokens/components/mac";

export interface MacTableHeadProps<C extends MacTableColumn> {
  columns: readonly C[];
  sort: TableSort<C>;
  onSort: (column: C) => void;
}

// The column titles. A click sorts by one, a second click turns it around.
export function MacTableHead<C extends MacTableColumn>({
  columns,
  sort,
  onSort,
}: MacTableHeadProps<C>): React.ReactElement {
  return (
    <View style={{ paddingHorizontal: macModelsTable.side }}>
      {/* Opaque as far as the rows that scroll behind it go, clear of the sidebar's shadow. */}
      <HStack className="bg-mac-content" style={{ height: macModelsTable.headHeight, paddingHorizontal: macModelsTable.padX }}>
        {columns.map((column) => {
          const { title, justify } = MAC_COLUMNS[column];
          const isSorted = sort.column === column;
          const order = isSorted ? `, sorted, ${sort.isDescending ? "descending" : "ascending"}` : "";
          return (
            <MacTableCell key={column} column={column} columns={columns}>
              <MacPressable
                className="flex-1"
                onPress={(): void => onSort(column)}
                accessibilityLabel={`${title}${order}`}
                accessibilityHint="Sorts by this column"
                accessibilityState={{ selected: isSorted }}
              >
                <HStack
                  {...(justify !== undefined ? { justify } : {})}
                  style={{ height: macModelsTable.headHeight, gap: macModelsTable.gap }}
                >
                  <Text variant="subhead" weight="semibold" tone="muted" numberOfLines={1}>
                    {title}
                  </Text>
                  {isSorted ? (
                    <Icon
                      icon={sort.isDescending ? ChevronDown : ChevronUp}
                      size={macModelsTable.sortGlyph}
                      stroke="strong"
                      tone="muted"
                    />
                  ) : null}
                </HStack>
              </MacPressable>
            </MacTableCell>
          );
        })}
        <View style={{ width: macModelsTable.column.action }} />
      </HStack>
      <View className="bg-border" style={{ height: macWindow.hairline }} />
    </View>
  );
}
