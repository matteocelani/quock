import { fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { TextInput } from "react-native";
import { FactEditorSheet } from "@/components/settings/FactEditorSheet";

jest.mock("lucide-react-native/icons/x", () => (): null => null);
jest.mock("@/components/layout/Sheet", () => ({
  Sheet: ({ children }: { children: React.ReactNode }): React.ReactNode => children,
}));
jest.mock("@/components/layout/SheetHeader", () => ({
  SheetHeader: ({ right }: { right: React.ReactNode }): React.ReactNode => right,
}));
jest.mock("@/components/ui/IconButton", () => ({ IconButton: (): null => null }));
jest.mock("@/components/ui/Button", () => ({
  Button: ({ onPress }: { onPress: () => void }): React.ReactElement => {
    const { Text } = jest.requireActual<typeof import("react-native")>("react-native");
    return <Text onPress={onPress}>Save</Text>;
  },
}));
jest.mock("@/components/patterns/AlertField", () => ({
  AlertField: ({ value, onChangeText }: { value: string; onChangeText: (text: string) => void }): React.ReactElement => {
    const rn = jest.requireActual<typeof import("react-native")>("react-native");
    return <rn.TextInput value={value} onChangeText={onChangeText} />;
  },
}));

function editor(isOpen: boolean, initialText: string, onSave: (text: string) => void = jest.fn()): React.ReactElement {
  return <FactEditorSheet isOpen={isOpen} title="Edit Fact" initialText={initialText} onSave={onSave} onClose={jest.fn()} />;
}

function fieldText(): unknown {
  return screen.UNSAFE_getByType(TextInput).props.value;
}

describe("FactEditorSheet", () => {
  it("keeps its own draft, and starts over each time it opens", () => {
    render(editor(true, "Likes tea"));
    fireEvent.changeText(screen.UNSAFE_getByType(TextInput), "Likes coffee");
    screen.rerender(editor(true, "Likes tea"));
    expect(fieldText()).toBe("Likes coffee");
    screen.rerender(editor(false, ""));
    expect(fieldText()).toBe("Likes coffee");
    screen.rerender(editor(true, "Lives in Turin"));
    expect(fieldText()).toBe("Lives in Turin");
  });

  it("saves what was typed, never an empty fact", () => {
    const onSave = jest.fn();
    render(editor(true, "", onSave));
    fireEvent.press(screen.getByText("Save"));
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.changeText(screen.UNSAFE_getByType(TextInput), "Likes tea");
    fireEvent.press(screen.getByText("Save"));
    expect(onSave).toHaveBeenCalledWith("Likes tea");
  });
});
