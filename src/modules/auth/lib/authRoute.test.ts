import {
  resolveAuthRoute,
  type AuthRouteInput,
} from "@/modules/auth/lib/authRoute";

const base: AuthRouteInput = {
  status: "unauthenticated",
  isOnLogin: false,
  hasConsent: true,
  isOnDeviceOnly: false,
  isOnboardingStarted: false,
};

describe("resolveAuthRoute", () => {
  it("holds while the sign-in check runs", () => {
    expect(resolveAuthRoute({ ...base, status: "checking" })).toBe("stay");
  });
  it("sends a signed-in person off the welcome flow to Home", () => {
    expect(
      resolveAuthRoute({ ...base, status: "authenticated", isOnLogin: true }),
    ).toBe("/c");
  });
  it("keeps a signed-in person in the app", () => {
    expect(resolveAuthRoute({ ...base, status: "authenticated" })).toBe("stay");
  });
  it("asks a signed-in person to consent again when the wording changed", () => {
    expect(
      resolveAuthRoute({ ...base, status: "authenticated", hasConsent: false }),
    ).toBe("/login");
    expect(
      resolveAuthRoute({
        ...base,
        status: "authenticated",
        hasConsent: false,
        isOnLogin: true,
      }),
    ).toBe("stay");
  });
  it("sends a signed-out person to Welcome", () => {
    expect(resolveAuthRoute(base)).toBe("/login");
    expect(resolveAuthRoute({ ...base, isOnLogin: true })).toBe("stay");
  });
  it("lets an on-device-only person use the app without an account", () => {
    expect(resolveAuthRoute({ ...base, isOnDeviceOnly: true })).toBe("stay");
  });
  it("sends an on-device-only person back to Home unless they opened Consent", () => {
    const local = { ...base, isOnDeviceOnly: true, isOnLogin: true };
    expect(resolveAuthRoute(local)).toBe("/c");
    expect(resolveAuthRoute({ ...local, isOnboardingStarted: true })).toBe(
      "stay",
    );
  });
});
