import Smartphone from "lucide-react-native/icons/smartphone";
import Tablet from "lucide-react-native/icons/tablet";
import { deviceIcon } from "@/components/ui/deviceIcon";

describe("deviceIcon", () => {
  it("draws the device the copy names", () => {
    expect(deviceIcon("phone")).toBe(Smartphone);
    expect(deviceIcon("pad")).toBe(Tablet);
    expect(deviceIcon()).toBe(Smartphone);
  });
});
