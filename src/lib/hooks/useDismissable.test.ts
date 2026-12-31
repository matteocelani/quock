import { renderHook } from "@testing-library/react-native";
import { dismissNewest, useDismissable } from "@/lib/hooks/useDismissable";

interface Props {
  isOpen: boolean;
  onDismiss: () => void;
}

function overlay(onDismiss: () => void): ReturnType<typeof renderHook<void, Props>> {
  return renderHook<void, Props>((props) => useDismissable(props.isOpen, props.onDismiss), {
    initialProps: { isOpen: true, onDismiss },
  });
}

describe("dismissNewest", () => {
  it("says so when nothing is open", () => {
    expect(dismissNewest()).toBe(false);
  });

  it("closes the newest overlay, then the one under it", () => {
    const [sheet, alert] = [jest.fn(), jest.fn()];
    overlay(sheet);
    const top = overlay(alert);
    expect(dismissNewest()).toBe(true);
    expect(alert).toHaveBeenCalledTimes(1);
    expect(sheet).not.toHaveBeenCalled();
    top.rerender({ isOpen: false, onDismiss: alert });
    dismissNewest();
    expect(sheet).toHaveBeenCalledTimes(1);
  });

  it("keeps the order when the one below gets a new callback", () => {
    const [stale, sheet, alert] = [jest.fn(), jest.fn(), jest.fn()];
    const below = overlay(stale);
    const top = overlay(alert);
    below.rerender({ isOpen: true, onDismiss: sheet });
    dismissNewest();
    expect(alert).toHaveBeenCalledTimes(1);
    top.unmount();
    dismissNewest();
    expect(sheet).toHaveBeenCalledTimes(1);
    expect(stale).not.toHaveBeenCalled();
  });
});
