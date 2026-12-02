// Turns what the person typed into a contains-pattern for `LIKE ? ESCAPE '\'`, so `%`, `_` and `\` match themselves.

export const LIKE_ESCAPE_CHAR = "\\";

export function containsPattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, (char) => `${LIKE_ESCAPE_CHAR}${char}`)}%`;
}
