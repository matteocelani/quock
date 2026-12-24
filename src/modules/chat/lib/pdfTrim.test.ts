import { pdfTrimOf } from "@/modules/chat/lib/pdfTrim";

describe("pdfTrimOf", () => {
  it("tags a long scan that was read up to the cap", () => {
    const stored = JSON.stringify({ pageCount: 84, pages: [{ page: 1, text: "a", isFromOcr: true }] });
    expect(pdfTrimOf(stored)).toEqual({ readPages: 30, pageCount: 84 });
  });
  it("leaves a short scan, a text layer and bad input alone", () => {
    expect(pdfTrimOf(JSON.stringify({ pageCount: 12, pages: [{ page: 1, text: "a", isFromOcr: true }] }))).toBeNull();
    expect(pdfTrimOf(JSON.stringify({ pageCount: 84, pages: [{ page: 1, text: "a" }] }))).toBeNull();
    expect(pdfTrimOf("nope")).toBeNull();
    expect(pdfTrimOf(null)).toBeNull();
  });
});
