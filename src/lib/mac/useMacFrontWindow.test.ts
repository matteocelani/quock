import { act, renderHook } from "@testing-library/react-native";
import type { MacWindows } from "@/lib/mac/macShell";
import { useMacFrontWindow } from "@/lib/mac/useMacFrontWindow";
import { useMacWindowStore } from "@/lib/stores/macWindow.store";

let mockTell: (windows: MacWindows) => void = () => undefined;
let mockAnswer: (windows: MacWindows | null) => void = () => undefined;
jest.mock("@/lib/mac/macShell", () => ({
  macShell: { getWindows: (): Promise<MacWindows | null> => new Promise((resolve) => (mockAnswer = resolve)) },
  onMacShell: (_event: string, listener: (windows: MacWindows) => void): (() => void) => {
    mockTell = listener;
    return () => undefined;
  },
}));

const known = (): MacWindows => {
  const { frontWindow, openWindows } = useMacWindowStore.getState();
  return { front: frontWindow, open: openWindows };
};
const answer = (windows: MacWindows | null): Promise<void> => act(async () => mockAnswer(windows));

describe("the windows the system tells of", () => {
  beforeEach(() => {
    useMacWindowStore.setState({ frontWindow: "main", openWindows: ["main"] });
    renderHook(() => useMacFrontWindow());
  });

  it("knows the ones it brought back before anyone listened", async () => {
    await answer({ front: "models", open: ["main", "models"] });
    expect(known()).toEqual({ front: "models", open: ["main", "models"] });
  });

  it("keeps to a change that came while they were read, and to what it has on an older build", async () => {
    await answer(null);
    expect(known()).toEqual({ front: "main", open: ["main"] });
    renderHook(() => useMacFrontWindow());
    act(() => mockTell({ front: "settings", open: ["main", "settings"] }));
    await answer({ front: "main", open: ["main"] });
    expect(known()).toEqual({ front: "settings", open: ["main", "settings"] });
  });
});
