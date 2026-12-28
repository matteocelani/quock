import { KEYBOARD_FLICK_VELOCITY } from "@/modules/chat/constants";
import { isDownwardFlick } from "@/modules/chat/lib/keyboardFlick";

const FAST = KEYBOARD_FLICK_VELOCITY * 2;
const SLOW = KEYBOARD_FLICK_VELOCITY / 2;

describe("isDownwardFlick", () => {
  it("reads iOS's content velocity, negative while the finger moves down", () => {
    expect(isDownwardFlick(-FAST, true)).toBe(true);
    expect(isDownwardFlick(FAST, true)).toBe(false);
  });

  it("reads Android's finger velocity, positive while it moves down", () => {
    expect(isDownwardFlick(FAST, false)).toBe(true);
    expect(isDownwardFlick(-FAST, false)).toBe(false);
  });

  it("leaves a slow drag, a held release and a missing velocity alone", () => {
    expect(isDownwardFlick(-SLOW, true)).toBe(false);
    expect(isDownwardFlick(0, true)).toBe(false);
    expect(isDownwardFlick(undefined, true)).toBe(false);
  });
});
