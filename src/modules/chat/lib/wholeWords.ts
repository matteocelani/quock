// Thai to Khmer, kana, Han and full-width forms: written without spaces, so there is no word end to wait for.
const UNSPACED_SCRIPTS =
  "\\u0E00-\\u0EFF\\u1000-\\u109F\\u1780-\\u17FF\\u3000-\\u30FF\\u3400-\\u9FFF\\uF900-\\uFAFF\\uFF00-\\uFFEF";
const OPEN_WORD = new RegExp(`[^\\s${UNSPACED_SCRIPTS}]+$`);

export interface WholeWords {
  // Takes the next chunk and returns the text that can show now, "" while its only word is still open.
  push: (chunk: string) => string;
  // The word still open once the reply is complete.
  flush: () => string;
}

// Holds the last word back until the space after it arrives. A reply cut anywhere then ends between two words, with
// their space already saved, so a continuation can neither glue onto a word nor land inside one.
export function createWholeWords(): WholeWords {
  let open = "";
  return {
    push: (chunk) => {
      const text = open + chunk;
      open = OPEN_WORD.exec(text)?.[0] ?? "";
      return text.slice(0, text.length - open.length);
    },
    flush: () => {
      const rest = open;
      open = "";
      return rest;
    },
  };
}
