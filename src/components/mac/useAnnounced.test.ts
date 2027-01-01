import { renderHook } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { useAnnounced } from "@/components/mac/useAnnounced";

it("says a line once per change of words, wherever it stands", () => {
  const say = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
  const said = (): unknown[] => say.mock.calls.map(([words]) => words);
  const initialProps: { words: string | null } = { words: "Ollama isn't running" };
  const useLine = ({ words }: { words: string | null }): void => useAnnounced("ollama", words);
  const sidebar = renderHook(useLine, { initialProps });
  // The sidebar slides out while the same line comes up over the composer.
  const floating = renderHook(useLine, { initialProps });
  sidebar.unmount();
  expect(said()).toEqual(["Ollama isn't running"]);
  floating.rerender({ words: "Starting Ollama…" });
  floating.rerender({ words: null });
  floating.rerender({ words: "Ollama isn't running" });
  expect(said()).toEqual(["Ollama isn't running", "Starting Ollama…", "Ollama isn't running"]);
});
