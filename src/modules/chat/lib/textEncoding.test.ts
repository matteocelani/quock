import { attachmentTextBlocks } from "@/modules/chat/lib/attachmentText";
import { isTextData, textDocBlocks } from "@/modules/chat/lib/documentText";
import { describePickFailures } from "@/modules/chat/lib/sendNotices";
import { decodeAnyText } from "@/modules/chat/lib/textEncoding";
import type { DbAttachment } from "@/lib/db/types";
import { asAttachmentId, asMessageId } from "@/lib/types/ids";

jest.mock("@/lib/device/macBuild", () => ({ IS_MAC_BUILD: true }));

const TEXT = "Città, perché, 日本";
const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);
const latin1 = (text: string): Uint8Array => Uint8Array.from(text, (char) => char.charCodeAt(0));
function utf16(text: string, isBigEndian: boolean): Uint8Array {
  const pair = (unit: number): number[] => (isBigEndian ? [unit >> 8, unit & 255] : [unit & 255, unit >> 8]);
  return Uint8Array.from([0xfeff, ...Array.from({ length: text.length }, (_, i) => text.charCodeAt(i))].flatMap(pair));
}
const row = (data: Uint8Array): DbAttachment => ({
  id: asAttachmentId(1),
  messageId: asMessageId(1),
  filename: "a.txt",
  mimeType: "text/plain",
  data,
  uri: null,
  sizeBytes: data.length,
  textContent: null,
  derivedFrom: null,
  isTextTrimmed: false,
});

describe("decodeAnyText", () => {
  it("reads UTF-8 and UTF-16 of both orders, with no mark left at the start", () => {
    for (const data of [utf8(TEXT), utf16(TEXT, false), utf16(TEXT, true)]) expect(decodeAnyText(data)).toBe(TEXT);
    const long = "è".repeat(20_001);
    expect(decodeAnyText(utf16(long, false))).toBe(long);
  });

  it("reads Western text, with the quotes and the euro of Windows", () => {
    expect(decodeAnyText(latin1("citt\xe0 \x93caff\xe8\x94 \x80 5"))).toBe("città “caffè” € 5");
  });

  it("keeps a UTF-8 file with one damaged letter as UTF-8", () => {
    expect(decodeAnyText(Uint8Array.of(...utf8("è à ù "), 0xe8))).toBe("è à ù \ufffd");
  });
});

describe("decodeAnyText on the bytes", () => {
  it("leaves UTF-8 alone when it holds the replacement character itself", () => {
    const text = "A lost letter shows as \ufffd.";
    expect(decodeAnyText(utf8(text))).toBe(text);
  });

  it.each(["Citt\u00e0", "\u65e5\u672c", "ok \u{1f34b}"])("leaves %s alone when it is cut inside its last letter", (text) => {
    const cut = utf8(text).subarray(0, -1);
    expect(decodeAnyText(cut)).toBe(new TextDecoder("utf-8").decode(cut));
  });

  it("still reads a Western text whose only accent is its last letter", () => {
    expect(decodeAnyText(latin1("caff\xe8"))).toBe("caffè");
  });

  it("lets a DOS end of file pass", () => {
    expect(decodeAnyText(latin1("citt\xe0 e caff\xe8\r\n\x1a"))).toBe("città e caffè\r\n");
    expect(decodeAnyText(Uint8Array.of(...utf8(TEXT), 0x1a))).toBe(TEXT);
  });
});

describe("a text file on the Mac", () => {
  it("is sent whole when it is full of accents", () => {
    expect(textDocBlocks([{ filename: "a.txt", data: latin1("\xe0\xe8\xec\xf2\xf9") }])).toEqual([{ filename: "a.txt", text: "àèìòù" }]);
  });

  it("is still told from a binary file", () => {
    expect(isTextData(Uint8Array.of(0xff, 1, 2, 0xfe, 3, 0xc0))).toBe(false);
  });

  it("is named to the model when it is empty or no text", () => {
    expect(attachmentTextBlocks(row(new Uint8Array()), false)[0].text).toContain("empty");
    expect(attachmentTextBlocks(row(Uint8Array.of(0xff, 1, 0xfe, 3)), false)[0].text).toContain("could not be read");
    expect(attachmentTextBlocks(row(utf8("hello")), false)[0].text).toBe("hello");
  });
});

describe("describePickFailures on the Mac", () => {
  it("says what happened before the names, which its one line cuts", () => {
    const failures = ["a.pdf", "b.txt", "c.txt"].map((filename) => ({ filename, reason: "empty" as const }));
    expect(describePickFailures(failures)?.description).toBe("Couldn't read a.pdf, b.txt and 1 more.");
    expect(describePickFailures(failures.slice(0, 1))?.description).toBe("It's empty. Your message was sent without it.");
  });
});
