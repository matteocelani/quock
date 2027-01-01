const mockAddListener = jest.fn(() => ({ remove: jest.fn() }));
let mockIsMacBuild = false;
jest.mock("expo", () => ({ requireOptionalNativeModule: () => ({ addListener: mockAddListener, isFront: () => false }) }));
jest.mock("@/lib/device/macBuild", () => ({
  get IS_MAC_BUILD(): boolean {
    return mockIsMacBuild;
  },
}));

function load(isMacBuild: boolean): typeof import("@/lib/mac/macShell") {
  mockIsMacBuild = isMacBuild;
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("@/lib/mac/macShell") as typeof import("@/lib/mac/macShell");
}

describe("macShell", () => {
  beforeEach(() => mockAddListener.mockClear());

  it("hears nothing on an iPhone, whose build carries the module and may lose its window in the background", () => {
    const { macShell, onMacShell } = load(false);
    onMacShell("onWindow", jest.fn())();
    expect(mockAddListener).not.toHaveBeenCalled();
    expect(macShell.isFront()).toBe(true);
  });

  it("follows the windows on a Mac", () => {
    const { macShell, onMacShell } = load(true);
    onMacShell("onWindow", jest.fn());
    expect(mockAddListener).toHaveBeenCalledTimes(1);
    expect(macShell.isFront()).toBe(false);
  });
});
