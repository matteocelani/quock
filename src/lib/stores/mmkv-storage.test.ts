import { mmkvStorage, scrubRemovedPreferences } from "@/lib/stores/mmkv-storage";

// The library's file as its C++ core writes it: entries are appended, packed only when they no longer fit, and trim()
// leaves a file of the smallest size alone.
const mockSmallest = 400;
const mockFile = { text: " ".repeat(mockSmallest), used: 0 };
jest.mock("react-native-mmkv", () => ({
  createMMKV: (): object => {
    const live = new Map<string, string>();
    const write = (entry: string): void => {
      mockFile.text = mockFile.text.slice(0, mockFile.used) + entry + mockFile.text.slice(mockFile.used + entry.length);
      mockFile.used += entry.length;
    };
    const pack = (size: number): void => {
      mockFile.text = mockFile.text.padEnd(size, " ");
      mockFile.used = 0;
      for (const [key, value] of live) write(`${key}=${value};`);
    };
    const append = (entry: string): void => {
      if (mockFile.used + entry.length >= mockFile.text.length) pack((mockFile.text.length + entry.length) * 2);
      write(entry);
    };
    return {
      get byteSize(): number {
        return mockFile.used;
      },
      getString: (key: string): string | undefined => live.get(key),
      set: (key: string, value: string): void => {
        append(`${key}=${value};`);
        live.set(key, value);
      },
      remove: (key: string): void => {
        append(`${key};`);
        live.delete(key);
      },
      trim: (): void => {
        if (mockFile.text.length <= mockSmallest) return;
        pack(mockFile.text.length);
        mockFile.text = mockFile.text.slice(0, Math.max(mockSmallest, mockFile.used * 2));
      },
    };
  },
}));

describe("scrubRemovedPreferences", () => {
  it("leaves no word of what was removed or replaced in the file, and keeps the rest", () => {
    mmkvStorage.setItem("theme", "dark");
    mmkvStorage.setItem("account", "ada@example.com");
    mmkvStorage.setItem("instruction", "Talk like a pirate");
    mmkvStorage.setItem("instruction", "none");
    mmkvStorage.removeItem("account");
    expect(mockFile.text).toContain("ada@example.com");
    expect(mockFile.text).toContain("Talk like a pirate");
    scrubRemovedPreferences();
    expect(mockFile.text).not.toContain("ada@example.com");
    expect(mockFile.text).not.toContain("Talk like a pirate");
    expect(mmkvStorage.getItem("theme")).toBe("dark");
    expect(mmkvStorage.getItem("instruction")).toBe("none");
    expect(mockFile.text.length).toBe(mockSmallest);
  });
});
