// The rules of the Mac's two model tables: what sorts first, what a filter keeps, which columns fit, where the keyboard
// goes. Pure, so they can be tested without a window.

import { DOUBLE_CLICK_MS } from "@/lib/constants/magic-numbers";
import { macModelsTable } from "@/lib/design/tokens/components/macModels";
import type { LoadedModel, OllamaModel } from "@/modules/models/api/ollamaModels";
import { modelPopularRank } from "@/modules/models/lib/catalog";
import { isQueryMatch, type CloudEntry } from "@/modules/models/lib/cloudList";
import { formatModelName } from "@/modules/models/lib/formatModelName";
import { localModelLabel, parameterCount } from "@/modules/models/lib/macModelWords";

export type LocalColumn = "name" | "parameters" | "quantization" | "size" | "memory";
export type CloudColumn = "name" | "goodFor" | "images" | "context" | "usage";

export interface TableSort<C> {
  column: C;
  isDescending: boolean;
}

export interface LocalRow {
  model: OllamaModel;
  label: string;
  // Null while it is not in memory.
  loaded: LoadedModel | null;
}

export const LOCAL_SORT: TableSort<LocalColumn> = { column: "name", isDescending: false };
export const CLOUD_SORT: TableSort<CloudColumn> = { column: "usage", isDescending: false };

// A first click on a figure asks for the largest; on a word, for the alphabet. Usage starts at the lightest.
const DESCENDING_FIRST: ReadonlySet<LocalColumn | CloudColumn> = new Set(["parameters", "size", "memory", "images", "context"]);

export function nextSort<C extends LocalColumn | CloudColumn>(sort: TableSort<C>, column: C): TableSort<C> {
  if (sort.column === column) return { column, isDescending: !sort.isDescending };
  return { column, isDescending: DESCENDING_FIRST.has(column) };
}

type SortValue = number | string | null;

function compareWords(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

// What is not known stays at the end whichever way the column is sorted.
function compareValues(a: SortValue, b: SortValue, isDescending: boolean): number {
  if (a === null || b === null) return Number(a === null) - Number(b === null);
  const order = typeof a === "string" ? compareWords(a, String(b)) : a - Number(b);
  return isDescending ? -order : order;
}

function localValue({ model, label, loaded }: LocalRow, column: LocalColumn): SortValue {
  if (column === "parameters") return parameterCount(model.parameterSize);
  if (column === "quantization") return model.quantization;
  if (column === "size") return model.bytes;
  if (column === "memory") return loaded?.memoryBytes ?? null;
  return label;
}

export function localRows(
  models: readonly OllamaModel[],
  loaded: readonly LoadedModel[],
  query: string,
  sort: TableSort<LocalColumn>,
): LocalRow[] {
  const inMemory = new Map(loaded.map((m) => [m.model, m]));
  return models
    .map((model) => ({ model, label: localModelLabel(model.model), loaded: inMemory.get(model.model) ?? null }))
    .filter((row) => isQueryMatch(row.label, query))
    .sort(
      (a, b) =>
        compareValues(localValue(a, sort.column), localValue(b, sort.column), sort.isDescending) ||
        compareWords(a.label, b.label),
    );
}

function cloudValue(entry: CloudEntry, column: CloudColumn): SortValue {
  if (column === "goodFor") return entry.summary ?? null;
  if (column === "images") return Number(entry.hasVision);
  if (column === "context") return entry.context;
  if (column === "usage") return entry.usage;
  return formatModelName(entry.model.name);
}

// ollama.com's Popular order, then the one of the names: two sizes of a model share one rank.
export function comparePopular(a: string, b: string): number {
  return (
    compareValues(modelPopularRank(a), modelPopularRank(b), false) ||
    compareWords(formatModelName(a), formatModelName(b))
  );
}

export function cloudRows(entries: readonly CloudEntry[], query: string, sort: TableSort<CloudColumn>): CloudEntry[] {
  return entries
    .filter((entry) => isQueryMatch(formatModelName(entry.model.name), query))
    .sort(
      (a, b) =>
        compareValues(cloudValue(a, sort.column), cloudValue(b, sort.column), sort.isDescending) ||
        comparePopular(a.model.name, b.model.name),
    );
}

export function localColumns(width: number): LocalColumn[] {
  return [
    "name",
    ...(width >= macModelsTable.firstColumnFrom ? (["parameters"] as const) : []),
    ...(width >= macModelsTable.secondColumnFrom ? (["quantization"] as const) : []),
    "size",
    "memory",
  ];
}

// Without its own column, whether a model reads images is told beside its name.
export function cloudColumns(width: number): CloudColumn[] {
  return [
    "name",
    ...(width >= macModelsTable.secondColumnFrom ? (["goodFor"] as const) : []),
    ...(width >= macModelsTable.firstColumnFrom ? (["images"] as const) : []),
    "context",
    "usage",
  ];
}

// The row an arrow key moves to. With nothing selected, or a selected row the filter hides, it starts at the near end.
export function nextSelection(names: readonly string[], selected: string | null, step: 1 | -1): string | null {
  const index = selected === null ? -1 : names.indexOf(selected);
  if (index === -1) return names.at(step === 1 ? 0 : -1) ?? null;
  return names[Math.min(names.length - 1, Math.max(0, index + step))] ?? null;
}

// The row that takes the selection when `removed` leaves.
export function selectionAfter(names: readonly string[], removed: string): string | null {
  const index = names.indexOf(removed);
  return index === -1 ? null : (names[index + 1] ?? names[index - 1] ?? null);
}

export interface RowPress {
  name: string;
  at: number;
}

export function isDoubleClick(last: RowPress | null, next: RowPress): boolean {
  return last !== null && last.name === next.name && next.at - last.at <= DOUBLE_CLICK_MS;
}

export interface RowPlace {
  // Of the row in the scrolled content, and how much of the view's top the head covers.
  top: number;
  height: number;
  covered: number;
  offset: number;
  viewport: number;
}

// Where to scroll so the row shows whole, or null when it does.
export function revealOffset({ top, height, covered, offset, viewport }: RowPlace): number | null {
  if (top - covered < offset) return Math.max(0, top - covered);
  return top + height > offset + viewport ? top + height - viewport : null;
}
