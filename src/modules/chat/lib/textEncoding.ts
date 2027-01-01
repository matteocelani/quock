// Reads a text file saved in something other than UTF-8: UTF-16, as Notepad and Excel write it, and Western (Windows).
// By hand, since not every engine's TextDecoder knows them.

const REPLACEMENT = "\ufffd";
// Ctrl-Z, which DOS programs put at the end of a text.
const DOS_END = 0x1a;
// Code units per String.fromCharCode call: its arguments go on the stack.
const CHUNK = 8192;
const BYTE_ORDER_MARK = 0xfeff;
// Windows-1252 differs from Latin-1 only in 0x80 to 0x9f.
const WINDOWS_START = 0x80;
const WINDOWS_CHARS = "€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ";
// What a text never holds: the control characters other than tab, the line ends and the form feed.
const CONTROL_CHARS = /[\0-\x08\x0b\x0e-\x1f]/;
// The lead bytes that are accented letters in Windows-1252, where a word may well end in one.
const WESTERN_LETTERS_START = 0xe0;

function fromUnits(length: number, unitAt: (index: number) => number): string {
  let text = "";
  for (let start = 0; start < length; start += CHUNK) {
    const units: number[] = [];
    for (let i = start; i < Math.min(start + CHUNK, length); i += 1) units.push(unitAt(i));
    text += String.fromCharCode(...units);
  }
  return text;
}

function utf16(data: Uint8Array): string | null {
  const mark = data.length < 2 ? 0 : data[0] * 256 + data[1];
  const isBigEndian = mark === BYTE_ORDER_MARK;
  if (!isBigEndian && mark !== 0xfffe) return null;
  const [high, low] = isBigEndian ? [0, 1] : [1, 0];
  return fromUnits(Math.floor(data.length / 2) - 1, (i) => data[(i + 1) * 2 + high] * 256 + data[(i + 1) * 2 + low]);
}

function windows1252(data: Uint8Array): string {
  return fromUnits(data.length, (i) => {
    const special = data[i] - WINDOWS_START;
    return special >= 0 && special < WINDOWS_CHARS.length ? WINDOWS_CHARS.charCodeAt(special) : data[i];
  });
}

// How many bytes a UTF-8 letter that starts with this one takes; 0 when none does.
function utf8Length(lead: number): number {
  if (lead >= 0xc2 && lead <= 0xdf) return 2;
  if (lead >= 0xe0 && lead <= 0xef) return 3;
  return lead >= 0xf0 && lead <= 0xf4 ? 4 : 0;
}

// Judged on the bytes: a UTF-8 file may hold a real U+FFFD, and one that was cut may end inside a letter.
function isMostlyUtf8(data: Uint8Array): boolean {
  let whole = 0;
  let broken = 0;
  for (let i = 0; i < data.length; ) {
    if (data[i] < WINDOWS_START) {
      i += 1;
      continue;
    }
    const length = utf8Length(data[i]);
    let end = i + 1;
    while (end < i + length && (data[end] & 0xc0) === 0x80) end += 1;
    if (length > 0 && end === i + length) whole += 1;
    else if (length > 0 && end === data.length) {
      // Nothing else to go by: "caffè" from Windows ends in one such byte.
      if (whole + broken === 0 && end === i + 1 && data[i] >= WESTERN_LETTERS_START) return false;
    } else broken += 1;
    i = end;
  }
  // A UTF-8 file with a damaged letter or two still holds more good ones, and stays UTF-8.
  return broken === 0 || whole > broken;
}

/** The text of a file, whatever it was saved as. What is no text at all comes back full of replacement characters. */
export function decodeAnyText(data: Uint8Array): string {
  const wide = utf16(data);
  if (wide !== null) return wide;
  const body = data[data.length - 1] === DOS_END ? data.subarray(0, -1) : data;
  const text = new TextDecoder("utf-8").decode(body);
  return !text.includes(REPLACEMENT) || CONTROL_CHARS.test(text) || isMostlyUtf8(body) ? text : windows1252(body);
}
