// Wraps each occurrence of the search term in bold markers so an opened search hit shows the matched word marked; code is left untouched.

const CODE_SPAN = /(```[\s\S]*?(?:```|$)|`[^`\n]*`)/g;

export function markSearchTerm(source: string, term: string): string {
  const needle = term.trim();
  if (needle.length === 0) return source;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(escaped, "gi");
  return source
    .split(CODE_SPAN)
    .map((part, index) => (index % 2 === 1 ? part : part.replace(pattern, (match) => `**${match}**`)))
    .join("");
}
