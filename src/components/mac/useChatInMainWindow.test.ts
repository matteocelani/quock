import { renderHook } from "@testing-library/react-native";
import { useChatInMainWindow } from "@/components/mac/useChatInMainWindow";
import { macShell } from "@/lib/mac/macShell";

const mockStartChatWith = jest.fn();
jest.mock("@/modules/chat/hooks/useStartChatWith", () => ({ useStartChatWith: (): jest.Mock => mockStartChatWith }));

it("brings the main window forward, then starts the chat", async () => {
  const order: string[] = [];
  jest.spyOn(macShell, "openMain").mockImplementation(() => void order.push("openMain"));
  mockStartChatWith.mockImplementation(() => void order.push("startChat"));
  const { result } = await renderHook(() => useChatInMainWindow());
  const model = { name: "qwen3:4b", isOnDevice: true };
  result.current(model);
  expect(order).toEqual(["openMain", "startChat"]);
  expect(mockStartChatWith).toHaveBeenCalledWith(model);
});
