// Wraps each occurrence of the search term in bold markers so an opened search hit shows the matched word marked.

// Left as written: code, links and math, which markers would break, and text that is bold already, where
// a marker closes the bold and shows its own stars.
const AS_WRITTEN = new RegExp(
  [
    /(?<=^|\n)[^\S\n]*(?<fence>`{3,}(?=[^`\n]*(?:\n|$))|~{3,})[\s\S]*?(?:\n[^\S\n]*\k<fence>|$)/,
    /```[\s\S]*?(?:```|$)|`[^`\n]*`/,
    /\[[^\]\n]*\]\([^)\n]*\)/,
    /\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([^\n]*?\\\)|\$(?=\S)[^$\n]*?\$(?!\d)/,
    /\*\*(?=[^\s*])(?:(?!\n\n)[\s\S])*?\S\*\*/,
  ]
    .map(({ source }) => source)
    .join("|"),
  "g",
);

export function markSearchTerm(source: string, term: string): string {
  const needle = term.trim();
  // A marker typed as the term is not in the text a reader sees.
  if (needle.length === 0 || /[*`]/.test(needle)) return source;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(escaped, "gi");
  const mark = (prose: string): string => prose.replace(pattern, (match) => `**${match}**`);
  let marked = "";
  let end = 0;
  for (const { 0: written, index } of source.matchAll(AS_WRITTEN)) {
    marked += mark(source.slice(end, index)) + written;
    end = index + written.length;
  }
  return marked + mark(source.slice(end));
}
