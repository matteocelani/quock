import {
  CHAT_AUTO_TITLE_MAX_CHARS,
  CHAT_GENERATED_TITLE_MAX_CHARS,
  CHAT_TITLE_SOURCE_MAX_CHARS,
} from "@/modules/chat/constants";
import {
  buildTitleRequest,
  placeholderChatTitle,
  sanitizeChatTitle,
} from "@/modules/chat/lib/chatTitle";

describe("sanitizeChatTitle", () => {
  it("keeps a clean title as it is", () => {
    expect(sanitizeChatTitle("Weather forecast for today")).toBe(
      "Weather forecast for today",
    );
  });

  it("trims and collapses whitespace", () => {
    expect(sanitizeChatTitle("  Weather   forecast \n")).toBe(
      "Weather forecast",
    );
  });

  it("strips surrounding quotes of any style", () => {
    expect(sanitizeChatTitle('"Weather forecast"')).toBe("Weather forecast");
    expect(sanitizeChatTitle("“Previsioni del meteo”")).toBe(
      "Previsioni del meteo",
    );
    expect(sanitizeChatTitle("«Prévisions météo»")).toBe("Prévisions météo");
  });

  it("strips trailing punctuation, inside or outside the quotes", () => {
    expect(sanitizeChatTitle("Weather forecast.")).toBe("Weather forecast");
    expect(sanitizeChatTitle('"Weather forecast!"')).toBe("Weather forecast");
    expect(sanitizeChatTitle('"Weather forecast".')).toBe("Weather forecast");
  });

  it("drops a title label and markdown emphasis", () => {
    expect(sanitizeChatTitle("**Title:** Weather forecast")).toBe(
      "Weather forecast",
    );
    expect(sanitizeChatTitle("# Weather forecast")).toBe("Weather forecast");
  });

  it("keeps only the first non-empty line", () => {
    expect(
      sanitizeChatTitle("\nWeather forecast\nThis title sums up the chat."),
    ).toBe("Weather forecast");
  });

  it("drops inline reasoning, closed or left open", () => {
    expect(
      sanitizeChatTitle("<think>the user asks</think>\nWeather forecast"),
    ).toBe("Weather forecast");
    expect(sanitizeChatTitle("<think>still reasoning")).toBeNull();
  });

  it("returns null when nothing is left", () => {
    expect(sanitizeChatTitle("")).toBeNull();
    expect(sanitizeChatTitle('  "..."  ')).toBeNull();
  });

  it("caps a long title at a word boundary", () => {
    const long =
      "A very long generated title that keeps going well past the limit we allow";
    const result = sanitizeChatTitle(long);
    expect(result).not.toBeNull();
    expect(result!.length).toBeLessThanOrEqual(CHAT_GENERATED_TITLE_MAX_CHARS);
    expect(long.startsWith(result!)).toBe(true);
    expect(long.charAt(result!.length)).toBe(" ");
  });
});

describe("placeholderChatTitle", () => {
  it("is the first line, capped", () => {
    expect(placeholderChatTitle("  Hello, test two\nsecond line")).toBe(
      "Hello, test two",
    );
    expect(
      placeholderChatTitle("x".repeat(CHAT_AUTO_TITLE_MAX_CHARS + 10)),
    ).toHaveLength(CHAT_AUTO_TITLE_MAX_CHARS);
  });
});

describe("buildTitleRequest", () => {
  it("carries only the first message and the reply, capped", () => {
    const wire = buildTitleRequest(
      "u".repeat(CHAT_TITLE_SOURCE_MAX_CHARS + 50),
      "Sunny.",
    );
    expect(wire).toHaveLength(2);
    expect(wire[0].role).toBe("system");
    expect(wire[1].role).toBe("user");
    expect(wire[1].content).toContain("u".repeat(CHAT_TITLE_SOURCE_MAX_CHARS));
    expect(wire[1].content).not.toContain(
      "u".repeat(CHAT_TITLE_SOURCE_MAX_CHARS + 1),
    );
    expect(wire[1].content).toContain("Sunny.");
  });
});
