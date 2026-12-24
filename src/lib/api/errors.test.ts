import {
  CloudAPIError,
  NetworkError,
  deriveMessageErrorCode,
  resetAtFromError,
} from "@/lib/api/errors";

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
