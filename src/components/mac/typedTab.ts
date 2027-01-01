// A multi-line field takes Tab as a letter. On the Mac it goes to the next field, so the one it typed is caught here.
export function isTypedTab(before: string, after: string): boolean {
  if (after.length !== before.length + 1) return false;
  for (let at = after.indexOf("\t"); at !== -1; at = after.indexOf("\t", at + 1)) {
    if (after.slice(0, at) + after.slice(at + 1) === before) return true;
  }
  return false;
}
