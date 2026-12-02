import { asChatId } from "@/lib/types/ids";
import { useComposerRestoreStore } from "@/modules/chat/stores/composerRestore.store";

describe("composerRestore store", () => {
  beforeEach(() => {
    useComposerRestoreStore.setState({ pending: null });
  });

  it("hands the text back once, to its own chat only", () => {
    const store = useComposerRestoreStore.getState();
    store.set({ chatId: asChatId("a"), text: "hello" });
    expect(store.take(asChatId("b"))).toBeNull();
    expect(store.take(asChatId("a"))).toBe("hello");
    expect(store.take(asChatId("a"))).toBeNull();
  });
});
