import { BYTES_PER_GB, DECIMAL_BYTES_PER_GB } from "@/lib/constants/magic-numbers";
import { suggestionRows } from "@/modules/models/lib/macSuggestions";

const SUGGESTIONS = [
  { model: "qwen3.5:4b", description: null, memoryBytes: 6 * DECIMAL_BYTES_PER_GB },
  { model: "gemma4", description: null, memoryBytes: 11 * DECIMAL_BYTES_PER_GB },
  { model: "qwen3.8:27b", description: null, memoryBytes: 28 * DECIMAL_BYTES_PER_GB },
  { model: "quiet:1b", description: null, memoryBytes: null },
];

function facts(macBytes: number | null): string[] {
  return suggestionRows(SUGGESTIONS, ["gemma4:latest"], macBytes).map((row) => `${row.fit}: ${row.fact}`);
}

it("tells what is here, what fits and what does not", () => {
  expect(facts(16 * BYTES_PER_GB)).toEqual([
    "fits: About 6 GB of memory",
    "installed: On This Mac",
    "tooLarge: Needs 28 GB. This Mac has 16 GB.",
    "fits: ",
  ]);
});

it("calls nothing too large on a Mac whose memory is not known", () => {
  expect(facts(null)[2]).toBe("fits: About 28 GB of memory");
});
