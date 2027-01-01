import {
  CloudAPIError,
  ContextTooLongError,
  NetworkError,
  OnDeviceModelError,
  deriveMessageErrorCode,
  isRefusal,
  isSaidOnReply,
  resetAtFromError,
} from "@/lib/api/errors";
import { pretendMac } from "@/lib/device/testMac";

describe("deriveMessageErrorCode", () => {
  it("keeps a plain 429 as a short-lived rate limit", () => {
    expect(
      deriveMessageErrorCode(new CloudAPIError(429, "rate_limited", 5)),
    ).toBe("rateLimited");
  });
  it("reads a 429 that names the plan allowance as the usage limit", () => {
    expect(
      deriveMessageErrorCode(
        new CloudAPIError(429, "rate_limited", 3600, "You've hit your usage limit"),
      ),
    ).toBe("subscription");
  });
  it("maps payment and subscription errors to the usage limit", () => {
    expect(
      deriveMessageErrorCode(new CloudAPIError(402, "quota_exceeded")),
    ).toBe("subscription");
    expect(
      deriveMessageErrorCode(new CloudAPIError(403, "subscription_required")),
    ).toBe("subscription");
  });
  it("tells a context overflow and a refusal from a generic cloud error", () => {
    expect(
      deriveMessageErrorCode(
        new CloudAPIError(400, "unknown", undefined, "exceeds the context length"),
      ),
    ).toBe("tooLong");
    expect(deriveMessageErrorCode("The model refused to answer")).toBe(
      "declined",
    );
    expect(deriveMessageErrorCode(new CloudAPIError(500))).toBe("cloud");
  });
  it("tells a full on-device context from any other on-device failure", () => {
    expect(deriveMessageErrorCode(new ContextTooLongError())).toBe("tooLong");
    expect(
      deriveMessageErrorCode(
        new Error("The on-device model failed", {
          cause: new Error("too long"),
        }),
      ),
    ).toBe("unknown");
  });
  it("keeps the reason an on-device model gave", () => {
    for (const reason of ["modelDamaged", "lowMemory", "declined"] as const) {
      expect(deriveMessageErrorCode(new OnDeviceModelError(reason))).toBe(
        reason,
      );
      expect(isRefusal(new OnDeviceModelError(reason))).toBe(true);
    }
  });
  it("knows an answer that says no from a stream that died", () => {
    expect(isRefusal(new CloudAPIError(429))).toBe(true);
    expect(isRefusal(new ContextTooLongError())).toBe(true);
    expect(isRefusal(new NetworkError())).toBe(false);
    expect(isRefusal(new Error("The on-device model failed"))).toBe(false);
  });
  it("keeps network and unknown shapes", () => {
    expect(deriveMessageErrorCode(new NetworkError())).toBe("network");
    expect(deriveMessageErrorCode("connection reset")).toBe("network");
    expect(deriveMessageErrorCode(42)).toBe("unknown");
  });
});

describe("resetAtFromError", () => {
  it("adds Retry-After seconds to now", () => {
    expect(
      resetAtFromError(new CloudAPIError(429, "rate_limited", 60), 1000),
    ).toBe(61000);
  });
  it("is null without a usable hint", () => {
    expect(
      resetAtFromError(new CloudAPIError(429, "rate_limited"), 1000),
    ).toBeNull();
    expect(resetAtFromError(new Error("x"), 1000)).toBeNull();
  });
});

describe("isSaidOnReply", () => {
  it("leaves a limit to the reply's card on the Mac, and to the toast on a phone", () => {
    const limit = new CloudAPIError(429, "rate_limited");
    expect(isSaidOnReply(limit)).toBe(false);
    const restore = pretendMac();
    expect(isSaidOnReply(limit)).toBe(true);
    expect(isSaidOnReply(new NetworkError("offline"))).toBe(false);
    restore();
  });
});
