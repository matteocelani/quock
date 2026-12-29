import { formatModelName } from "@/modules/models/lib/formatModelName";

describe("formatModelName", () => {
  it("names Apple Intelligence as people know it, never by its internal id", () => {
    expect(formatModelName("apple-intelligence")).toBe("Apple Intelligence");
  });

  it("drops what only the wire needs from a model's name", () => {
    expect(formatModelName("qwen3-vl:235b-cloud")).toBe("qwen3-vl:235b");
    expect(formatModelName("qwen3.5:2b-mlx-bf16")).toBe("qwen3.5:2b");
    expect(formatModelName("kimi-k2.6:cloud")).toBe("kimi-k2.6");
  });
});
