import { thinkFor, thinkOptions } from "@/modules/chat/lib/thinkLevel";

describe("thinkOptions", () => {
  const labels = (values: (boolean | string)[]): string[] => thinkOptions(values).map((o) => o.label);

  it("offers on and off to a model that only knows those", () => {
    expect(labels([false, true])).toEqual(["Automatic", "On", "Off"]);
  });

  it("lists named levels in the server's order, with Off only where the model allows it", () => {
    expect(labels(["low", "medium", "high"])).toEqual(["Automatic", "Low", "Medium", "High"]);
    expect(labels([false, "high", "xhigh", "max"])).toEqual(["Automatic", "High", "Extra High", "Max", "Off"]);
  });

  it("is empty for a model that cannot think", () => {
    expect(labels([])).toEqual([]);
    expect(labels([false])).toEqual([]);
  });
});

describe("thinkFor", () => {
  it("goes back to automatic when the model lacks the chat's level, which would be a 400", () => {
    expect(thinkFor("high", ["low", "high"])).toBe("high");
    expect(thinkFor("high", [false, true])).toBeNull();
    expect(thinkFor(false, ["low", "high"])).toBeNull();
    expect(thinkFor(true, [])).toBeNull();
  });
});
