import {
  applyVisionGate,
  buildAttachment,
  deriveFilename,
  isTotalTooLarge,
  settlePrepared,
  validateAttachment,
} from "@/modules/chat/lib/attachmentDraft";
import type { UiAttachment } from "@/modules/chat/types";

const photo = (over: Partial<UiAttachment> = {}): UiAttachment => ({
  id: "a",
  filename: "lake.jpg",
  uri: "file:///lake.jpg",
  mimeType: "image/jpeg",
  sizeBytes: 4_800_000,
  status: "ready",
  ...over,
});

describe("attachmentDraft", () => {
  it("names a file from its uri", () => {
    expect(deriveFilename("file:///a/b/lake.jpg?x=1", "photo.jpg")).toBe("lake.jpg");
    expect(deriveFilename("file:///a/", "photo.jpg")).toBe("photo.jpg");
  });
  it("judges size and type at pick time", () => {
    expect(validateAttachment(38_000_000, "application/pdf", "q3.pdf")).toBe("too_large");
    expect(validateAttachment(2_400_000, undefined, "plan.dwg")).toBe("unsupported_type");
    expect(validateAttachment(1_000, "image/jpeg", "a.jpg")).toBeNull();
  });
  it("starts a valid photo as preparing and a document as ready", () => {
    expect(buildAttachment({ filename: "a.jpg", uri: "u", mimeType: "image/jpeg" }, 10).status).toBe("preparing");
    expect(buildAttachment({ filename: "a.pdf", uri: "u", mimeType: "application/pdf", data: new Uint8Array(1) }, 10).status).toBe("ready");
    expect(buildAttachment({ filename: "a.dwg", uri: "u" }, 10).status).toBe("invalid");
  });
  it("settles a prepared photo, catching a real size over the cap", () => {
    expect(settlePrepared(photo({ status: "preparing", progress: 0.5 }))).not.toHaveProperty("progress");
    expect(settlePrepared(photo({ status: "preparing", sizeBytes: 21_000_000 })).invalidReason).toBe("too_large");
  });
  it("marks photos bad for a model without vision, even while preparing", () => {
    const out = applyVisionGate([photo({ status: "preparing" })], false);
    expect(out[0]?.invalidReason).toBe("vision_required");
    expect(applyVisionGate([photo()], true)[0]?.status).toBe("ready");
  });
  it("catches a pile that is only too large together", () => {
    expect(isTotalTooLarge([photo({ sizeBytes: 9_000_000 }), photo({ id: "b", sizeBytes: 12_000_000 })])).toBe(true);
    expect(isTotalTooLarge([photo()])).toBe(false);
  });
});
