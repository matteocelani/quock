import { createWholeWords } from "@/modules/chat/lib/wholeWords";

function shown(chunks: string[]): string[] {
  const words = createWholeWords();
  return chunks.map((chunk) => words.push(chunk));
}

describe("createWholeWords", () => {
  it("shows a word only once the space after it has arrived", () => {
    expect(shown(["She tried to keep", " the lights", " on"])).toEqual([
      "She tried to ",
      "keep the ",
      "lights ",
    ]);
  });

  it("never shows part of a word split across chunks", () => {
    expect(
      shown(["un lampo illumin", "ò l'orizzonte, e una temp", "esta "]),
    ).toEqual(["un lampo ", "illuminò l'orizzonte, e una ", "tempesta "]);
  });

  it("holds the punctuation and Markdown that belong to the word", () => {
    expect(shown(["- **Rome**", ": the", " capital,"])).toEqual([
      "- ",
      "**Rome**: ",
      "the ",
    ]);
  });

  it("does not wait for a space in Chinese and Japanese", () => {
    expect(shown(["长城是中国", "古代的，"])).toEqual([
      "长城是中国",
      "古代的，",
    ]);
    expect(shown(["桜の花びらが"])).toEqual(["桜の花びらが"]);
  });

  it("holds only the open word after text without spaces", () => {
    expect(shown(["日本のTok", "yo です"])).toEqual(["日本の", "Tokyo です"]);
  });

  it("keeps every character, whitespace included", () => {
    const chunks = ["def f(x):\n    ret", "urn x\n\n", "Done 👍", "🏽."];
    const words = createWholeWords();
    const text = chunks.map((chunk) => words.push(chunk)).join("");
    expect(text + words.flush()).toBe(chunks.join(""));
    expect(words.flush()).toBe("");
  });
});
