import { CloudAPIError, NetworkError } from "@/lib/api/errors";
import {
  SIGN_IN_FAILED_DEFAULT,
  signInErrorMessage,
} from "@/modules/auth/lib/signInError";

describe("signInErrorMessage", () => {
  it("asks for the connection when nothing more is known", () => {
    expect(signInErrorMessage(new NetworkError())).toBe(SIGN_IN_FAILED_DEFAULT);
    expect(signInErrorMessage(new Error("boom"))).toBe(SIGN_IN_FAILED_DEFAULT);
  });
  it("lets ollama.com's own sentence replace the second half", () => {
    const limited = new CloudAPIError(
      429,
      "rate_limited",
      30,
      "Too many sign-in attempts. Try again in a minute.",
    );
    expect(signInErrorMessage(limited)).toBe(
      "Couldn’t sign in. Too many sign-in attempts. Try again in a minute.",
    );
  });
  it("ignores the client's generated message", () => {
    expect(signInErrorMessage(new CloudAPIError(500))).toBe(
      SIGN_IN_FAILED_DEFAULT,
    );
  });
});
