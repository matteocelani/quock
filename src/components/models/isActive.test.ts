import { isActive } from "@/components/models/ModelPickerResults";
import { useLocalModelNamesStore } from "@/lib/stores/localModelNames.store";

// Stand-ins: these import icons as ES modules, which Jest does not transform.
jest.mock("@/components/patterns/StateView", () => ({
  StateView: "StateView",
}));
jest.mock("@/components/models/AppleIntelligenceCard", () => ({
  AppleIntelligenceCard: "AppleIntelligenceCard",
}));
jest.mock("@/components/models/PickerStates", () => ({
  LibraryLinkCard: "LibraryLinkCard",
}));
jest.mock("@/components/models/ModelRows", () => ({
  CloudRow: "CloudRow",
  LocalSearchRow: "LocalSearchRow",
}));

describe("isActive", () => {
  beforeEach(() =>
    useLocalModelNamesStore.setState({ names: ["gpt-oss:20b"] }),
  );
  afterEach(() => useLocalModelNamesStore.setState({ names: [] }));

  it("checks only the side in use when a model is local and on the cloud", () => {
    expect(isActive("gpt-oss:20b", "gpt-oss:20b", null)).toBe(true);
    expect(isActive("gpt-oss:20b-cloud", "gpt-oss:20b", null)).toBe(false);
    expect(isActive("gpt-oss:20b-cloud", "gpt-oss:20b-cloud", null)).toBe(true);
    expect(isActive("gpt-oss:20b", "gpt-oss:20b-cloud", null)).toBe(false);
  });

  it("still matches a cloud model however the chat spelled it, and a row being confirmed", () => {
    expect(isActive("glm-5.2", "glm-5.2:cloud", null)).toBe(true);
    expect(isActive("glm-5.2", undefined, "glm-5.2")).toBe(true);
    expect(isActive("glm-5.2", undefined, null)).toBe(false);
  });
});
