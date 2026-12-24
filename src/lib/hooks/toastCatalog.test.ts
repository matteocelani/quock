import { MEMORY_FACT_MAX_CHARS } from "@/lib/constants/magic-numbers";
import { attachLimitToast, factRefusedToast, modelReadyToast, sendFailedToast } from "@/lib/hooks/toastCatalog";

describe("toast catalog", () => {
  it("gives a failed send its reason and Try Again", () => {
    const onTryAgain = jest.fn();
    const toast = sendFailedToast(onTryAgain);
    expect(toast.title).toBe("Couldn't send.");
    expect(toast.description).toBe("Check your connection. Your text is back in the composer.");
    expect(toast.action?.label).toBe("Try Again");
    toast.action?.onPress();
    expect(onTryAgain).toHaveBeenCalledTimes(1);
  });

  it("makes a full attachment strip a refused tap with a Warning haptic", () => {
    const toast = attachLimitToast("files", 8);
    expect(toast.title).toBe("You can attach up to 8 files");
    expect(toast.tone).toBe("info");
    expect(toast.haptic).toBe("warning");
  });

  it("words the model-ready toast as the catalogue does", () => {
    const ready = modelReadyToast("qwen3.5:2b", "1.6 GB", () => undefined);
    expect(ready.title).toBe("qwen3.5:2b is ready");
    expect(ready.description).toBe("1.6 GB · works offline");
    expect(ready.action?.label).toBe("Use");
  });

  it("words each refused fact as a warning", () => {
    expect(factRefusedToast("empty").title).toBe("Type a fact first.");
    expect(factRefusedToast("tooLong").title).toBe(`Facts can be up to ${MEMORY_FACT_MAX_CHARS} characters.`);
    expect(factRefusedToast("secret").title).toBe("That looks like a number or a key, so it isn't saved.");
    expect(factRefusedToast("duplicate")).toEqual({ title: "That fact is already remembered.", tone: "warning" });
  });
});
