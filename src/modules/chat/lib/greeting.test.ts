import { greetingFor, heroCopyFor } from "@/modules/chat/lib/greeting";

describe("greetingFor", () => {
  it("follows the time of day", () => {
    expect(greetingFor(8)).toBe("Good morning");
    expect(greetingFor(14)).toBe("Good afternoon");
    expect(greetingFor(21)).toBe("Good evening");
    expect(greetingFor(2)).toBe("Good evening");
  });
  it("adds the first name when there is one", () => {
    expect(greetingFor(8, " Alex ")).toBe("Good morning, Alex");
    expect(greetingFor(8, "")).toBe("Good morning");
  });
});

describe("heroCopyFor", () => {
  it("welcomes someone with no name yet", () => {
    expect(heroCopyFor(8)).toEqual({ title: "Welcome to Quock", subtitle: "Ask anything to get started." });
  });
  it("greets by name once there is one", () => {
    expect(heroCopyFor(8, "Alex")).toEqual({ title: "Good morning, Alex", subtitle: "What can I help with?" });
  });
});
