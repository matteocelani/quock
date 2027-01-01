import { readFailure } from "@/modules/chat/lib/attachmentText";

let mockIsMac = true;
jest.mock("@/lib/device/macBuild", () => ({
  get IS_MAC_BUILD(): boolean {
    return mockIsMac;
  },
}));

const WORDS = new TextEncoder().encode("rain, wind");
const COMPILED = new Uint8Array([0xcf, 0xfa, 0xed, 0xfe, 0, 0x01, 0x80, 0xff, 0xc3, 0, 0x91, 0xe2]);
const NOTHING = new Uint8Array();

describe("readFailure", () => {
  beforeEach(() => {
    mockIsMac = true;
  });

  it("says what stopped a PDF, and nothing when it was read", () => {
    expect(readFailure("a.pdf", "application/pdf", WORDS, { pages: [], pageCount: 0, failure: "password" })).toBe("password");
    expect(readFailure("a.pdf", "application/pdf", WORDS, { pages: [], pageCount: 0 })).toBeNull();
  });

  it("names an empty text file and one that is not text", () => {
    expect(readFailure("a.txt", "text/plain", NOTHING, null)).toBe("empty");
    expect(readFailure("a.txt", "text/plain", COMPILED, null)).toBe("binary");
    expect(readFailure("a.txt", "text/plain", WORDS, null)).toBeNull();
  });

  it("leaves pictures alone, and every text file on a phone", () => {
    expect(readFailure("a.png", "image/png", NOTHING, null)).toBeNull();
    mockIsMac = false;
    expect(readFailure("a.txt", "text/plain", NOTHING, null)).toBeNull();
  });
});
