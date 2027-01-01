// Reads a text file saved in something other than UTF-8: UTF-16, as Notepad and Excel write it, and Western (Windows).
// By hand, since not every engine's TextDecoder knows them.

const REPLACEMENT = "\ufffd";
// Code units per String.fromCharCode call: its arguments go on the stack.
const CHUNK = 8192;
const BYTE_ORDER_MARK = 0xfeff;
// Windows-1252 differs from Latin-1 only in 0x80 to 0x9f.
const WINDOWS_START = 0x80;
const WINDOWS_CHARS = "€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ";
// What a text never holds: the control characters other than tab, the line ends and the form feed.
const CONTROL_CHARS = /[\0-\x08\x0b\x0e-\x1f]/;
const NON_ASCII = /[^\0-\x7f]/g;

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

/** The text of a file, whatever it was saved as. What is no text at all comes back full of replacement characters. */
export function decodeAnyText(data: Uint8Array): string {
  const wide = utf16(data);
  if (wide !== null) return wide;
  const text = new TextDecoder("utf-8").decode(data);
  const broken = text.split(REPLACEMENT).length - 1;
  // A UTF-8 file with a damaged letter or two still holds more good ones, and stays UTF-8.
  const isUtf8 = broken === 0 || (text.match(NON_ASCII)?.length ?? 0) > broken * 2;
  return isUtf8 || CONTROL_CHARS.test(text) ? text : windows1252(data);
}
