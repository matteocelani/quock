import type { User } from "@/gotypes";
import {
  accountView,
  addressProblemText,
  cloudValue,
  formatAddress,
  formatInstalled,
  ollamaStatusRow,
  type AccountFacts,
} from "@/components/mac/settings/ollamaRows";

const ADA = { id: "u1", name: "Ada" } as User;
const BOB = { id: "u2", name: "Bob" } as User;
const RUNNING: AccountFacts = {
  cloudBackend: "ollama",
  status: "running",
  accountStatus: "signedIn",
  user: ADA,
  otherUser: null,
  directUser: null,
};

describe("the Ollama pane", () => {
  it("offers one thing that helps, and nothing while Ollama runs", () => {
    expect(ollamaStatusRow("running", true)).toEqual({ value: "Running", dot: "on", action: null });
    expect(ollamaStatusRow("notRunning", true).action).toBe("open");
    expect(ollamaStatusRow("notRunning", false).action).toBeNull();
    expect(ollamaStatusRow("notInstalled", false).action).toBe("get");
    expect(ollamaStatusRow("tooOld", true)).toMatchObject({ value: "Needs an update", action: "open" });
  });

  it("counts the models only while Ollama answers", () => {
    expect(formatInstalled("running", [2.6e9, 8.1e9, 1.7e9])).toMatch(/^3 · \d+\.\d GB$/);
    expect(formatInstalled("running", [])).toBe("0");
    expect(formatInstalled("running", undefined)).toBe("—");
    expect(formatInstalled("notRunning", [2.6e9])).toBe("—");
  });

  it("shows the address without its scheme, and says why one is refused", () => {
    expect(formatAddress("http://127.0.0.1:11434")).toBe("127.0.0.1:11434");
    expect(addressProblemText("notThisMac")).toBe("Quock connects only to Ollama on this Mac.");
    expect(addressProblemText("empty")).toBeNull();
  });

  it("names the account Ollama holds, even one whose chats are not on screen", () => {
    expect(accountView(RUNNING)).toEqual({ kind: "signedIn", user: ADA });
    expect(accountView({ ...RUNNING, accountStatus: "differs", user: null, otherUser: BOB })).toEqual({
      kind: "signedIn",
      user: BOB,
    });
    expect(accountView({ ...RUNNING, accountStatus: "signedOut", user: null })).toEqual({ kind: "signedOut" });
    expect(accountView({ ...RUNNING, accountStatus: "unknown", user: null })).toEqual({ kind: "checking" });
  });

  it("offers Try Again only to an Ollama that answers", () => {
    expect(accountView({ ...RUNNING, accountStatus: "unavailable" })).toEqual({ kind: "unavailable", canRetry: true });
    expect(accountView({ ...RUNNING, status: "notRunning" })).toEqual({ kind: "unavailable", canRetry: false });
  });

  it("says the cloud is on only when a cloud model would answer", () => {
    expect(cloudValue(false, null)).toBe("On");
    expect(cloudValue(false, "noConsent")).toBe("Off");
    expect(cloudValue(false, "signedOut")).toBe("Not signed in");
    expect(cloudValue(false, "accountChanged")).toBe("Off");
    expect(cloudValue(true, "noConsent")).toBe("Turned off in Ollama");
  });

  it("reads Quock's own sign-in on the direct connection, whatever Ollama says", () => {
    const direct: AccountFacts = { ...RUNNING, cloudBackend: "direct", directUser: BOB };
    expect(accountView(direct)).toEqual({ kind: "signedIn", user: BOB });
    expect(accountView({ ...direct, directUser: null })).toEqual({ kind: "signedOut" });
    expect(accountView({ ...RUNNING, cloudBackend: null, status: "notInstalled" })).toEqual({ kind: "signedOut" });
  });
});
