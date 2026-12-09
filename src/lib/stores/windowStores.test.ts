import { describe, expect, it, jest } from "@jest/globals";
import { render } from "@testing-library/react-native";
import React from "react";
import { useWindowStores, type WindowStores } from "@/lib/contexts/WindowStoresContext";
import { WindowStoresProvider } from "@/lib/stores/windowStores";
import { asChatId, asMessageId } from "@/lib/types/ids";

// Each probe hands back the stores its window's provider made.
function renderWindows(): { first: () => WindowStores; second: () => WindowStores; rerender: () => void } {
  const seen: Record<"first" | "second", WindowStores | null> = { first: null, second: null };
  function Probe({ name }: { name: "first" | "second" }): null {
    seen[name] = useWindowStores();
    return null;
  }
  const tree = (): React.ReactElement =>
    React.createElement(
      React.Fragment,
      null,
      React.createElement(WindowStoresProvider, null, React.createElement(Probe, { name: "first" })),
      React.createElement(WindowStoresProvider, null, React.createElement(Probe, { name: "second" })),
    );
  const { rerender } = render(tree());
  const read = (name: "first" | "second") => (): WindowStores => {
    const stores = seen[name];
    if (stores === null) throw new Error(`${name} window never rendered`);
    return stores;
  };
  return { first: read("first"), second: read("second"), rerender: (): void => rerender(tree()) };
}

describe("WindowStoresProvider", () => {
  it("gives each window its own shell and overlay stores", () => {
    const { first, second } = renderWindows();
    expect(first().shell).not.toBe(second().shell);
    expect(first().overlay).not.toBe(second().overlay);
  });

  it("one window's sidebar, open chat and overlay never reach the other", () => {
    const { first, second } = renderWindows();
    first().shell.getState().openSidebar();
    first().shell.getState().setActiveChat(asChatId("chat-1"));
    first().overlay.getState().openSources(asMessageId(4));
    expect(second().shell.getState()).toMatchObject({ isSidebarOpen: false, activeChatId: null });
    expect(second().overlay.getState().open).toBeNull();
    second().overlay.getState().openChatMenu();
    expect(first().overlay.getState().open).toEqual({ kind: "sources", messageId: asMessageId(4) });
  });

  it("keeps a window's stores across renders", () => {
    const { first, rerender } = renderWindows();
    const before = first();
    before.shell.getState().openSidebar();
    rerender();
    expect(first()).toBe(before);
    expect(first().shell.getState().isSidebarOpen).toBe(true);
  });

  it("refuses a store read outside a window", () => {
    function Orphan(): null {
      useWindowStores();
      return null;
    }
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => render(React.createElement(Orphan))).toThrow("inside <WindowStoresProvider>");
  });
});
