import {
  BRANCH_TITLE_PREFIX,
  branchTitle,
} from "@/modules/chat/lib/branchTitle";

describe("branchTitle", () => {
  it("prefixes the source title", () => {
    expect(branchTitle("Trip to Lisbon")).toBe("Branch – Trip to Lisbon");
  });

  it("does not stack the prefix when branching a branch", () => {
    expect(branchTitle(`${BRANCH_TITLE_PREFIX}Trip to Lisbon`)).toBe(
      "Branch – Trip to Lisbon",
    );
  });

  it("re-prefixes a chat branched before the rename", () => {
    expect(branchTitle("Fork – Trip to Lisbon")).toBe("Branch – Trip to Lisbon");
  });

  it("still reads as a branch when the source has no title", () => {
    expect(branchTitle("")).toBe("Branch");
    expect(branchTitle("   ")).toBe("Branch");
  });

  it("drops the source title's outer whitespace", () => {
    expect(branchTitle("  Trip  ")).toBe("Branch – Trip");
  });
});
