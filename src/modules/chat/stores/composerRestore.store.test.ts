import { asChatId } from "@/lib/types/ids";
import { useComposerRestoreStore } from "@/modules/chat/stores/composerRestore.store";

describe("composerRestore store", () => {
  beforeEach(() => {
    useComposerRestoreStore.setState({ pending: null, sender: null });
  });

  it("hands the text back once, to its own chat only", () => {
    const store = useComposerRestoreStore.getState();
    store.set({ chatId: asChatId("a"), text: "hello" });
    expect(store.take(asChatId("b"))).toBeNull();
    expect(store.take(asChatId("a"))?.text).toBe("hello");
    expect(store.take(asChatId("a"))).toBeNull();
  });

  it("sends again only through the composer of the same chat", () => {
    const store = useComposerRestoreStore.getState();
    const send = jest.fn();
    const unregister = store.registerSender({ chatId: asChatId("a"), send, take: () => [] });
    store.sendAgain(asChatId("b"));
    expect(send).not.toHaveBeenCalled();
    store.sendAgain(asChatId("a"));
    expect(send).toHaveBeenCalledTimes(1);
    unregister();
    store.sendAgain(asChatId("a"));
    expect(send).toHaveBeenCalledTimes(1);
  });
});
