import { macModelsTable } from "@/lib/design/tokens/components/macModels";
import type { LoadedModel, OllamaModel } from "@/modules/models/api/ollamaModels";
import { describeCloudModel } from "@/modules/models/lib/cloudList";
import {
  CLOUD_SORT,
  cloudColumns,
  cloudRows,
  isDoubleClick,
  LOCAL_SORT,
  localColumns,
  localRows,
  nextSelection,
  nextSort,
  revealOffset,
  selectionAfter,
} from "@/modules/models/lib/macModelTable";

function installed(model: string, fields: Partial<OllamaModel> = {}): OllamaModel {
  return {
    model,
    bytes: 1,
    capabilities: ["completion"],
    digest: "",
    modifiedAt: 0,
    format: null,
    family: null,
    parameterSize: null,
    quantization: null,
    contextLength: null,
    ...fields,
  };
}

const MODELS = [
  installed("qwen3:14b", { parameterSize: "14.8B", bytes: 9 }),
  installed("qwen3:4b", { parameterSize: "4.0B", bytes: 2 }),
  installed("tiny:latest", { parameterSize: "268.10M", bytes: 1 }),
  installed("mystery:1b", { bytes: 5 }),
];
const LOADED: LoadedModel[] = [
  { model: "qwen3:4b", memoryBytes: 5, gpuShare: 1, contextLength: null, expiresAt: null },
];

function names(rows: readonly { model: { model: string } }[]): string[] {
  return rows.map((row) => row.model.model);
}

describe("localRows", () => {
  it("sorts names as a person counts, and shows them as they were typed", () => {
    const rows = localRows(MODELS, LOADED, "", LOCAL_SORT);
    expect(names(rows)).toEqual(["mystery:1b", "qwen3:4b", "qwen3:14b", "tiny:latest"]);
    expect(rows.map((row) => row.label)).toEqual(["mystery:1b", "qwen3:4b", "qwen3:14b", "tiny"]);
  });

  it("compares parameters as amounts and keeps the unknown ones last both ways", () => {
    const order = (isDescending: boolean): string[] =>
      names(localRows(MODELS, LOADED, "", { column: "parameters", isDescending }));
    expect(order(true)).toEqual(["qwen3:14b", "qwen3:4b", "tiny:latest", "mystery:1b"]);
    expect(order(false)).toEqual(["tiny:latest", "qwen3:4b", "qwen3:14b", "mystery:1b"]);
  });

  it("joins what is in memory and filters by name", () => {
    const rows = localRows(MODELS, LOADED, " QWEN3 ", { column: "memory", isDescending: true });
    expect(names(rows)).toEqual(["qwen3:4b", "qwen3:14b"]);
    expect(rows.map((row) => row.loaded?.memoryBytes)).toEqual([5, undefined]);
  });
});

describe("cloudRows", () => {
  const entries = ["kimi-k3:cloud", "gpt-oss:120b-cloud", "beam:cloud", "nobody-knows:cloud"].map((name) =>
    describeCloudModel({ name }, undefined),
  );

  it("starts with the lightest on the plan, Popular order among equals, the unknown last", () => {
    expect(cloudRows(entries, "", CLOUD_SORT).map((e) => e.model.name)).toEqual([
      "beam:cloud",
      "gpt-oss:120b-cloud",
      "kimi-k3:cloud",
      "nobody-knows:cloud",
    ]);
  });

  it("keeps two sizes of one model in the same order whatever the server answers", () => {
    const sizes = ["gpt-oss:120b-cloud", "gpt-oss:20b-cloud"].map((name) => describeCloudModel({ name }, undefined));
    const names = (list: typeof sizes): string[] => cloudRows(list, "", CLOUD_SORT).map((e) => e.model.name);
    expect(names(sizes)).toEqual(["gpt-oss:20b-cloud", "gpt-oss:120b-cloud"]);
    expect(names([...sizes].reverse())).toEqual(names(sizes));
  });

  it("does not match the suffix that is not shown", () => {
    expect(cloudRows(entries, "cloud", CLOUD_SORT)).toEqual([]);
  });
});

describe("columns and sorting", () => {
  it("drops the least needed column first as the view narrows", () => {
    expect(localColumns(760)).toEqual(["name", "parameters", "quantization", "size", "memory"]);
    expect(localColumns(699)).toEqual(["name", "quantization", "size", "memory"]);
    expect(localColumns(579)).toEqual(["name", "size", "memory"]);
    expect(cloudColumns(579)).toEqual(["name", "context", "usage"]);
  });

  it("leaves room for the button at the end of a row at every width", () => {
    const { column, side, padX } = macModelsTable;
    const tooWide = Array.from({ length: 300 }, (_, index) => 560 + index).filter((width) => {
      const columns = localColumns(width).reduce((sum, name) => sum + (name === "name" ? column.nameMin : column[name]), 0);
      return columns + column.action > width - 2 * (side + padX);
    });
    expect(tooWide).toEqual([]);
  });

  it("turns a column around on the second click, and asks for the largest figure first", () => {
    const bySize = nextSort(LOCAL_SORT, "size");
    expect(bySize).toEqual({ column: "size", isDescending: true });
    expect(nextSort(bySize, "size")).toEqual({ column: "size", isDescending: false });
    expect(nextSort(bySize, "name")).toEqual({ column: "name", isDescending: false });
  });
});

describe("selection", () => {
  const rows = ["a", "b", "c"];

  it("moves within the list, and enters it at the near end", () => {
    expect(nextSelection(rows, "b", 1)).toBe("c");
    expect(nextSelection(rows, "c", 1)).toBe("c");
    expect(nextSelection(rows, null, 1)).toBe("a");
    expect(nextSelection(rows, "filtered out", -1)).toBe("c");
    expect(nextSelection([], null, 1)).toBeNull();
  });

  it("goes to the next row when one is deleted, or the one before at the end", () => {
    expect(selectionAfter(rows, "a")).toBe("b");
    expect(selectionAfter(rows, "c")).toBe("b");
    expect(selectionAfter(["a"], "a")).toBeNull();
  });

  it("counts a double click only on the same row and in time", () => {
    const first = { name: "a", at: 1000 };
    expect(isDoubleClick(first, { name: "a", at: 1400 })).toBe(true);
    expect(isDoubleClick(first, { name: "b", at: 1400 })).toBe(false);
    expect(isDoubleClick(first, { name: "a", at: 1600 })).toBe(false);
    expect(isDoubleClick(null, first)).toBe(false);
  });
});

describe("revealOffset", () => {
  const view = { height: 32, covered: 26, offset: 100, viewport: 300 };

  it("leaves a whole row alone and brings in one under the head or past the end", () => {
    expect(revealOffset({ ...view, top: 200 })).toBeNull();
    expect(revealOffset({ ...view, top: 110 })).toBe(84);
    expect(revealOffset({ ...view, top: 390 })).toBe(122);
    expect(revealOffset({ ...view, top: 10 })).toBe(0);
  });
});
