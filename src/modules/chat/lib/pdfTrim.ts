// A scan is read only up to a page cap, so its tile keeps a lasting “First 30 pages · of 84” tag. Derived from the text
// the send stored, which is the single record of what was actually read.

import { PDF_OCR_MAX_PAGES } from "@/modules/chat/constants";

export interface PdfTrim {
  readPages: number;
  pageCount: number;
}

// Null for anything that was read whole, or whose stored text is missing or malformed.
export function pdfTrimOf(textContent: string | null): PdfTrim | null {
  if (textContent === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(textContent);
  } catch (err) {
    console.warn("pdfTrimOf: unreadable stored text", err);
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const { pages, pageCount, fromOcr } = parsed as Record<string, unknown>;
  if (typeof pageCount !== "number" || pageCount <= PDF_OCR_MAX_PAGES) return null;
  if (!Array.isArray(pages)) return null;
  // Only a recognised scan is cut at the cap; a text layer is always read whole.
  const hasOcr =
    fromOcr === true ||
    pages.some((p) => typeof p === "object" && p !== null && (p as { isFromOcr?: unknown }).isFromOcr === true);
  return hasOcr ? { readPages: PDF_OCR_MAX_PAGES, pageCount } : null;
}
