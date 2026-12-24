import { describeAnswer } from "@/lib/notifications/answerNotification";

describe("describeAnswer", () => {
  it("uses the chat title and the first line of the reply", () => {
    expect(
      describeAnswer("Cherry blossoms in Kyoto", "Peak bloom lands in April.\n\nMore."),
    ).toEqual({ title: "Cherry blossoms in Kyoto", body: "Peak bloom lands in April." });
  });

  it("drops markdown marks and blank leading lines", () => {
    expect(describeAnswer("Chat", "\n## **Heads up** here").body).toBe("Heads up here");
  });

  it("falls back when there is nothing to show", () => {
    expect(describeAnswer(undefined, "")).toEqual({
      title: "Quock",
      body: "Your answer is ready.",
    });
  });
});
