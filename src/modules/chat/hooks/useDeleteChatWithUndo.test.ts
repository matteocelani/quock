import { renderHook } from "@testing-library/react-native";
import { useToastStore } from "@/lib/stores/toast.store";
import { asChatId } from "@/lib/types/ids";
import { useDeleteChatWithUndo } from "@/modules/chat/hooks/useDeleteChatWithUndo";
import { pendingDeletes, usePendingDeleteStore } from "@/modules/chat/stores/pendingDelete.store";

const mockDelete = jest.fn(() => Promise.resolve());
jest.mock("@/modules/chat/hooks/useDeleteChat", () => ({ useDeleteChat: () => ({ mutateAsync: mockDelete }) }));

const A = asChatId("a");
const B = asChatId("b");
const titles = (): string[] => useToastStore.getState().items.map((item) => item.title);

beforeEach(() => {
  jest.useFakeTimers();
  mockDelete.mockClear();
});
afterEach(() => {
  pendingDeletes.flush();
  jest.useRealTimers();
});

describe("useDeleteChatWithUndo", () => {
  it("takes the toast down when the delete is undone from elsewhere", async () => {
    const { result } = await renderHook(() => useDeleteChatWithUndo());
    result.current(A);
    expect(titles()).toEqual(["Chat deleted"]);
    pendingDeletes.undo(A);
    expect(titles()).toEqual([]);
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it("keeps the newer toast when the older delete runs", async () => {
    const { result } = await renderHook(() => useDeleteChatWithUndo());
    result.current(A);
    result.current(B);
    await jest.advanceTimersByTimeAsync(0);
    expect(usePendingDeleteStore.getState().hiddenIds).toEqual([B]);
    expect(titles()).toEqual(["Chat deleted"]);
  });
});
