const THINK_OPEN = "<think>";
const THINK_CLOSE = "</think>";
const INVISIBLE = /[\u200B\u2060\uFEFF]/g;
const PARTIAL_THINK_TAG = /<\/?t(?:h(?:i(?:n(?:k>?)?)?)?)?$/;

interface ContentSpan {
  start: number;
  end: number;
}

interface InlineThinkParse {
  content: string;
  thinking: string;
  isThinking: boolean;
  roundContent: string;
}

function parseInlineThink(raw: string, roundStart: number): InlineThinkParse {
  if (
    !raw.includes(THINK_OPEN) &&
    !raw.includes(THINK_CLOSE) &&
    !PARTIAL_THINK_TAG.test(raw)
  ) {
    return {
      content: raw,
      thinking: "",
      isThinking: false,
      roundContent: raw.slice(roundStart),
    };
  }
  let contentSpans: ContentSpan[] = [];
  let thinking = "";
  let i = 0;
  let isInThink = false;
  const appendContent = (start: number, end: number): void => {
    if (start === end) return;
    contentSpans = [...contentSpans, { start, end }];
  };
  while (i < raw.length) {
    if (isInThink) {
      const close = raw.indexOf(THINK_CLOSE, i);
      if (close === -1) {
        thinking += raw.slice(i);
        break;
      }
      thinking += raw.slice(i, close);
      i = close + THINK_CLOSE.length;
      isInThink = false;
      continue;
    }
    const open = raw.indexOf(THINK_OPEN, i);
    const close = raw.indexOf(THINK_CLOSE, i);
    if (open === -1 && close === -1) {
      appendContent(i, raw.length);
      break;
    }
    // A closing tag before any opener: the text up to it was unmarked reasoning (kimi's pattern).
    if (close !== -1 && (open === -1 || close < open)) {
      thinking += raw.slice(i, close);
      i = close + THINK_CLOSE.length;
      continue;
    }
    appendContent(i, open);
    i = open + THINK_OPEN.length;
    isInThink = true;
  }
  const joined = contentSpans
    .map(({ start, end }) => raw.slice(start, end))
    .join("");
  // Hide a half-arrived tag (e.g. "<thi") at the streaming tail so it never flashes in the answer.
  const partial = joined.match(PARTIAL_THINK_TAG);
  const content = partial
    ? joined.slice(0, joined.length - partial[0].length)
    : joined;
  let offset = 0;
  // Source spans distinguish a visible final round from text swallowed by an inherited thought, even when repeated.
  const roundContent =
    roundStart === raw.length
      ? ""
      : contentSpans
          .map(({ start, end }) => {
            const spanOffset = offset;
            offset += end - start;
            const keptLength = Math.max(
              0,
              Math.min(end - start, content.length - spanOffset),
            );
            return raw.slice(Math.max(start, roundStart), start + keptLength);
          })
          .join("");
  return { content, thinking, isThinking: isInThink, roundContent };
}

// Some models stream reasoning INLINE as <think>…</think>; re-parsing the full buffer survives split tags.
export function splitInlineThink(raw: string): {
  content: string;
  thinking: string;
  // Whether the buffer ENDS inside an unclosed think span, since answer growth alone cannot detect a bare close.
  isThinking: boolean;
} {
  const { content, thinking, isThinking } = parseInlineThink(raw, raw.length);
  return { content, thinking, isThinking };
}

function normalizeVisibleText(content: string): string {
  return content.replace(INVISIBLE, "").trim();
}

export function hasVisibleText(raw: string): boolean {
  return normalizeVisibleText(splitInlineThink(raw).content).length > 0;
}

export function visibleRoundText(raw: string, roundStart: number): string {
  return parseInlineThink(raw, roundStart).roundContent;
}

export function hasVisibleRoundText(raw: string, roundStart: number): boolean {
  return normalizeVisibleText(visibleRoundText(raw, roundStart)).length > 0;
}
