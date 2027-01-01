import { cloudHold, type CloudHoldFacts } from "@/modules/auth/lib/cloudHold";

const READY: CloudHoldFacts = {
  block: null,
  isSwitchUnanswered: false,
  isOllamaBackend: true,
  ollama: "running",
  authStatus: "authenticated",
  accountStatus: "signedIn",
};

describe("cloudHold", () => {
  it("holds nothing back once Ollama answers with an account", () => {
    expect(cloudHold(READY)).toBeNull();
  });

  it("tells of a stopped Ollama before its account, which nobody can read then", () => {
    const stopped = { ...READY, ollama: "notRunning", authStatus: "unauthenticated", accountStatus: "unknown" } as const;
    expect(cloudHold(stopped)).toBe("ollamaNotRunning");
    expect(cloudHold({ ...stopped, block: "signedOut" })).toBe("ollamaNotRunning");
    expect(cloudHold({ ...stopped, block: "noConsent" })).toBe("noConsent");
    expect(cloudHold({ ...stopped, ollama: "starting" })).toBe("checking");
  });

  it("leaves Ollama out of Quock's own sign-in", () => {
    expect(cloudHold({ ...READY, isOllamaBackend: false, ollama: "notRunning" })).toBeNull();
    expect(cloudHold({ ...READY, isOllamaBackend: false, authStatus: "unauthenticated" })).toBe("signedOut");
  });

  it("tells a switch nobody is here to answer for from one Ollama can turn on", () => {
    const direct = { ...READY, isOllamaBackend: false, ollama: "notRunning", block: "cloudOff" } as const;
    expect(cloudHold(direct)).toBe("cloudOff");
    expect(cloudHold({ ...direct, isSwitchUnanswered: true })).toBe("switchUnanswered");
    expect(cloudHold({ ...direct, isSwitchUnanswered: true, block: "noConsent" })).toBe("noConsent");
  });

  it("never calls an account signed out that could not be checked", () => {
    const facts = { ...READY, authStatus: "unauthenticated" } as const;
    expect(cloudHold({ ...facts, accountStatus: "unavailable" })).toBe("accountUnchecked");
    expect(cloudHold({ ...facts, accountStatus: "signedOut", block: "signedOut" })).toBe("signedOut");
    expect(cloudHold({ ...facts, authStatus: "checking", accountStatus: "unknown" })).toBe("checking");
  });
});
