// "Get More Models": every model Ollama has for download. A family that runs here is a card with a chip per size; one
// that does not is a quiet row with its reason, shown with the filter off or by a search.

// design: 30-model.html#Model · local · get more models

import CloudAlert from "lucide-react-native/icons/cloud-alert";
import HardDrive from "lucide-react-native/icons/hard-drive";
import Lock from "lucide-react-native/icons/lock";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import WifiOff from "lucide-react-native/icons/wifi-off";
import React, { useMemo, type ReactElement, type ReactNode } from "react";
import { type LucideIcon } from "lucide-react-native";
import { SheetListPage } from "@/components/layout/SheetListPage";
import {
  LibraryFamilyCard,
  type LibraryChipActions,
} from "@/components/models/LibraryFamilyCard";
import { LibraryFilters } from "@/components/models/ModelPickerChrome";
import {
  UnavailableModelRow,
  unavailableRows,
  type UnavailableRowItem,
} from "@/components/models/UnavailableModelRow";
import { AsyncContent } from "@/components/patterns/AsyncContent";
import { Row } from "@/components/patterns/Row";
import { Section } from "@/components/patterns/Section";
import type { StateContent } from "@/components/patterns/StateView";
import { Stack } from "@/components/ui/Stack";
import { useSheetMetrics } from "@/lib/design/sheetMetrics";
import { componentLayout } from "@/lib/design/tokens";
import { deviceNoun } from "@/lib/device/idiom";
import { toAsyncStatus } from "@/lib/hooks/asyncStatus";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { INSTALL_RATIO } from "@/modules/models/constants";
import {
  searchLibrary,
  type LibraryModel,
} from "@/modules/models/lib/localLibrary";
import { IS_COMPACTED } from "@/modules/models/lib/modelPicker";

const MP = componentLayout.modelPicker;

interface HowItWorksRow {
  icon: LucideIcon;
  title: string;
  text: string;
}

const HOW_IT_WORKS = [
  { icon: Lock, title: "Private", text: `Runs on this ${deviceNoun()}. Nothing is sent.` },
  { icon: WifiOff, title: "Works offline", text: "No connection or account needed." },
  {
    icon: HardDrive,
    title: "Smaller once installed",
    text: `Quock compacts each model to about ${Math.round(INSTALL_RATIO * 100)}%.`,
  },
] as const satisfies readonly HowItWorksRow[];

const HOW_IT_WORKS_CARD = (
  <Section isRaised testID="model-how-it-works">
    {HOW_IT_WORKS.filter((row) => IS_COMPACTED || row.icon !== HardDrive).map(
      (row) => (
        <Row
          key={row.title}
          preset="fact"
          icon={row.icon}
          label={row.title}
          subtitle={row.text}
        />
      ),
    )}
  </Section>
);

function failedState(_error: unknown, retry: () => void): StateContent {
  return {
    icon: CloudAlert,
    title: "Couldn’t load models",
    message: "The Ollama library couldn’t be reached this time.",
    actions: [
      {
        label: "Try Again",
        icon: RotateCw,
        onPress: retry,
        variant: "primary",
        testID: "model-library-retry",
      },
    ],
    testID: "model-library-error",
  };
}

// Nothing found, nothing that fits, or nothing at all: each says which, and only the filter's own offers a way on.
function emptyState(
  isSearching: boolean,
  hasUnfit: boolean,
  onShowAll: () => void,
): StateContent {
  if (isSearching)
    return {
      message: "No downloadable model matches your search.",
      testID: "model-library-empty",
    };
  if (hasUnfit)
    return {
      message: `None of the models Quock runs fits this ${deviceNoun()}.`,
      actions: [
        {
          label: "Show All Models",
          onPress: onShowAll,
          variant: "secondary",
          testID: "model-library-show-all",
        },
      ],
      testID: "model-library-none-fit",
    };
  return {
    message: "No models are available to download right now.",
    testID: "model-library-empty",
  };
}

const renderUnavailable = ({
  item,
}: {
  item: UnavailableRowItem;
}): ReactElement => <UnavailableModelRow item={item} />;
const keyOf = (item: UnavailableRowItem): string => item.family;

export interface PickerLibraryProps extends Omit<
  LibraryChipActions,
  "installedNames" | "downloads"
> {
  models: readonly LibraryModel[];
  // Android alone reads its list live: a failed read shows its own state with Try Again, never an empty list.
  isLoading: boolean;
  error: unknown;
  onRetry: () => void;
  // "Fits this iPhone": on (the default), only what can be downloaded; off, every model, those that run here first.
  isFitsOnly: boolean;
  onToggleFits: () => void;
}

export interface OnDeviceLibraryProps
  extends
    PickerLibraryProps,
    Pick<LibraryChipActions, "installedNames" | "downloads"> {
  // The sheet's pinned header, and the controls that scroll with the list at accessibility sizes.
  header: ReactNode;
  scrolledControls: ReactNode;
  query: string;
  freeBytes: number | null;
}

export const OnDeviceLibrary = React.memo(function OnDeviceLibrary({
  header,
  scrolledControls,
  models,
  isLoading,
  error,
  onRetry,
  isFitsOnly,
  onToggleFits,
  query,
  freeBytes,
  ...chips
}: OnDeviceLibraryProps): React.ReactElement {
  const colors = useThemeColors();
  const m = useSheetMetrics();
  const isSearching = query.trim() !== "";
  const { cards, unavailable } = useMemo(
    () => searchLibrary(models, query, isFitsOnly),
    [models, query, isFitsOnly],
  );
  const rows = useMemo(() => unavailableRows(unavailable), [unavailable]);
  const before = (
    <Stack gap={m.listGap}>
      {scrolledControls}
      <LibraryFilters
        isFitsOnly={isFitsOnly}
        onToggleFits={onToggleFits}
        freeBytes={freeBytes}
        isSearching={isSearching}
      />
      {cards.length === 0 && rows.length > 0 ? null : (
        <Stack gap={MP.familyCard.gap}>
          <AsyncContent
            status={toAsyncStatus(
              { isLoading, isError: error != null },
              models.length > 0,
            )}
            data={cards}
            error={error}
            retry={onRetry}
            layout="inline"
            loading="spinner"
            failed={failedState}
            empty={emptyState(
              isSearching,
              isFitsOnly && models.length > 0,
              onToggleFits,
            )}
            isEmpty={(list) => list.length === 0}
          >
            {(list) =>
              list.map((card) => (
                <LibraryFamilyCard key={card.family} card={card} {...chips} />
              ))
            }
          </AsyncContent>
        </Stack>
      )}
    </Stack>
  );
  return (
    <SheetListPage
      header={header}
      gap={m.listGap}
      rows={rows}
      renderRow={renderUnavailable}
      rowKey={keyOf}
      before={before}
      after={HOW_IT_WORKS_CARD}
      rowsGap={MP.libraryGap}
      bottomRoom={MP.listPadBottom}
      fadeColor={colors.surfaceRaised}
      resetKey={`${query}:${isFitsOnly}`}
      testID="model-library-scroll"
    />
  );
});
