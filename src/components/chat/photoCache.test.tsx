import { render, screen } from "@testing-library/react-native";
import type { ImageProps } from "expo-image";
import React from "react";
import { AttachmentChip } from "@/components/chat/AttachmentChip";
import { PhotoViewer } from "@/components/chat/PhotoViewer";
import { MacComposerChip } from "@/components/mac/MacComposerChip";

jest.mock("expo-image", () => ({ Image: "ExpoImage" }));
jest.mock("react-native-reanimated", () => ({
  ...jest.requireActual<object>("react-native-reanimated/mock"),
  useReducedMotion: (): boolean => false,
}));
jest.mock("react-native-gesture-handler", () => {
  const gesture: object = new Proxy({}, { get: () => (): object => gesture });
  return {
    Gesture: new Proxy({}, { get: () => (): object => gesture }),
    GestureDetector: ({ children }: React.PropsWithChildren): React.ReactNode => children,
  };
});
jest.mock("@/components/layout/Presenter", () => ({
  Presenter: ({ children }: React.PropsWithChildren): React.ReactNode => children,
}));
jest.mock("@/lib/device/DeviceProvider", () => ({
  useLayoutMetrics: (): object => ({}),
  useDevice: (): object => ({ insets: { top: 0, bottom: 0 }, width: 390, height: 844, window: { width: 390, height: 844 }, margin: 16, pose: "flat", regions: { alert: { x: 0, y: 0, width: 390, height: 844 }, display: { x: 0, y: 0, width: 390, height: 844 } } }),
}));
jest.mock("@/lib/device/textScale", () => ({ useTextScale: (): object => ({ isLarge: false }) }));
jest.mock("@/lib/hooks/useToast", () => ({ useToast: (): (() => void) => jest.fn() }));
jest.mock("@/lib/theme/ThemeContext", () => ({
  useTheme: (): object => ({ isDark: false }),
  useThemeColors: (): Record<string, string> => new Proxy({}, { get: (): string => "#000000" }),
}));
// Stand-ins: these import icons as ES modules, which Jest does not transform, or read the window.
jest.mock("lucide-react-native/icons/circle-alert", () => "CircleAlert");
jest.mock("lucide-react-native/icons/file-text", () => "FileText");
jest.mock("lucide-react-native/icons/file-x", () => "FileX");
jest.mock("lucide-react-native/icons/share", () => "Share");
jest.mock("lucide-react-native/icons/x", () => "X");
jest.mock("@/components/chat/AttachmentRing", () => ({ AttachmentRing: "AttachmentRing" }));
jest.mock("@/components/ui/Tag", () => ({ Tag: "Tag" }));
jest.mock("@/components/ui/IconButton", () => ({ IconButton: "IconButton" }));
jest.mock("@/components/ui/Text", () => ({ Text: "Text" }));
jest.mock("@/components/ui/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/ui/Pressable", () => ({ Pressable: "Pressable" }));
jest.mock("@/components/ui/Spinner", () => ({ Spinner: "Spinner" }));
jest.mock("@/components/mac/MacPressable", () => ({ MacPressable: "MacPressable" }));
jest.mock("@/lib/mac/MacControl", () => ({ MacControl: "MacControl" }));

// The image library's own copy on disk would stay after the chat, its photos and their files are deleted.
it.each([
  ["in its bubble", <AttachmentChip key="chip" filename="kyoto.jpg" isImage uri="file:///kyoto.jpg" sizeBytes={3} />],
  [
    "in the Mac's composer",
    <MacComposerChip
      key="mac"
      attachment={{ id: "a", filename: "kyoto.jpg", mimeType: "image/jpeg", uri: "file:///kyoto.jpg", sizeBytes: 3, status: "ready" }}
      onRemove={jest.fn()}
      onOpen={jest.fn()}
    />,
  ],
  ["full screen", <PhotoViewer key="viewer" isOpen uri="file:///kyoto.jpg" filename="kyoto.jpg" stamp="Today" onClose={jest.fn()} />],
])("draws a chat's photo %s without a copy on disk", (_name, element) => {
  render(element);
  const image = screen.UNSAFE_getByType("ExpoImage" as unknown as React.ComponentType<ImageProps>);
  expect(image.props.cachePolicy).toBe("memory");
});
