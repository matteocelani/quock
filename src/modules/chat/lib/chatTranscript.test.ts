import { chatTranscript } from "@/modules/chat/lib/chatTranscript";

describe("chatTranscript", () => {
  it("names each visible turn and separates them with a blank line", () => {
    expect(
      chatTranscript([
        { role: "user", content: "Hi" },
        { role: "assistant", content: "Hello." },
      ]),
    ).toBe("You: Hi\n\nQuock: Hello.");
  });
  it("leaves out tool rows and empty turns", () => {
    expect(
      chatTranscript([
        { role: "user", content: "Search it" },
        { role: "tool", content: "{}" },
        { role: "assistant", content: "" },
      ]),
    ).toBe("You: Search it");
  });
  it("is empty for a chat with nothing to share", () => {
    expect(chatTranscript([])).toBe("");
  });
});
