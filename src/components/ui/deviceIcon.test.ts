import Laptop from "lucide-react-native/icons/laptop";
import Smartphone from "lucide-react-native/icons/smartphone";
import Tablet from "lucide-react-native/icons/tablet";
import { deviceIcon } from "@/components/ui/deviceIcon";

jest.mock("lucide-react-native/icons/laptop", () => "Laptop");
jest.mock("lucide-react-native/icons/smartphone", () => "Smartphone");
jest.mock("lucide-react-native/icons/tablet", () => "Tablet");

describe("deviceIcon", () => {
  it("draws the device the copy names", () => {
    expect(deviceIcon("phone")).toBe(Smartphone);
    expect(deviceIcon("pad")).toBe(Tablet);
    expect(deviceIcon("mac")).toBe(Laptop);
    expect(deviceIcon()).toBe(Smartphone);
  });
});
