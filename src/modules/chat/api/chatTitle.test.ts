import type { ApiClient } from "@/lib/api/client";
import { useLocalModelNamesStore } from "@/lib/stores/localModelNames.store";
import { requestChatTitle } from "@/modules/chat/api/chatTitle";

describe("requestChatTitle", () => {
  const json = jest.fn(async () => ({ message: { content: "Trip to Rome" } }));
  const client = { json } as unknown as ApiClient;
  const messages = [{ role: "user" as const, content: "private" }];

  beforeEach(() => {
    json.mockClear();
    useLocalModelNamesStore.setState({ names: ["qwen3.5:0.8b"] });
  });

  it("never asks the cloud to title a chat held on this phone", async () => {
    await expect(
      requestChatTitle(client, "qwen3.5:0.8b", messages),
    ).rejects.toThrow();
    expect(json).not.toHaveBeenCalled();
  });

  it("asks the cloud for a cloud chat's title", async () => {
    await expect(requestChatTitle(client, "glm-5.2", messages)).resolves.toBe(
      "Trip to Rome",
    );
  });
});
