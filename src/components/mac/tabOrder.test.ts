import { moveTab, placeTabStop, type TabStop } from "@/components/mac/tabOrder";

let mockIsNavigationOn = false;
jest.mock("@/lib/mac/macShell", () => ({ macShell: { isKeyboardNavigationOn: (): boolean => mockIsNavigationOn } }));

const ALL: readonly TabStop[] = ["chatList", "send", "composer", "model", "chatSearch", "attach", "thinking", "webSearch"];

describe("Tab in the main window", () => {
  let focused: TabStop;
  let leave: (() => void)[];
  const place = (stops: readonly TabStop[]): void => {
    leave.push(...stops.map((stop) => placeTabStop(stop, () => (focused = stop))));
  };
  const walk = (isBack: boolean, steps: number): TabStop[] =>
    Array.from({ length: steps }, () => {
      moveTab(focused, isBack);
      return focused;
    });

  beforeEach(() => {
    focused = "composer";
    leave = [];
    mockIsNavigationOn = false;
  });
  afterEach(() => leave.forEach((remove) => remove()));

  it("goes through the text fields and the list alone, as the Mac does by default", () => {
    place(ALL);
    expect(walk(false, 3)).toEqual(["chatSearch", "chatList", "composer"]);
    expect(walk(true, 3)).toEqual(["chatList", "chatSearch", "composer"]);
  });

  it("goes through the composer's buttons with keyboard navigation on", () => {
    mockIsNavigationOn = true;
    place(ALL);
    const order = ["attach", "webSearch", "thinking", "model", "send", "chatSearch", "chatList", "composer"];
    expect(walk(false, 8)).toEqual(order);
    expect(walk(true, 8)).toEqual([...order.slice(0, -1).reverse(), "composer"]);
  });

  it("passes over what is dimmed or hidden", () => {
    mockIsNavigationOn = true;
    place(["composer", "attach", "model"]);
    expect(walk(false, 3)).toEqual(["attach", "model", "composer"]);
  });

  it("stays where it is when there is nowhere else", () => {
    place(["composer"]);
    expect(walk(false, 1)).toEqual(["composer"]);
  });

  it("gives the newest of two composers the keyboard, and the older one once that is gone", () => {
    const older = jest.fn();
    const newer = jest.fn();
    leave.push(placeTabStop("composer", older));
    const removeNewer = placeTabStop("composer", newer);
    moveTab("chatSearch", false);
    removeNewer();
    moveTab("chatSearch", false);
    expect([newer.mock.calls.length, older.mock.calls.length]).toEqual([1, 1]);
  });
});
