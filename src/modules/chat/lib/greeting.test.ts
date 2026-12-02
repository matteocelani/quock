import { greetingFor } from "@/modules/chat/lib/greeting";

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
