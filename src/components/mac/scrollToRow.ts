// How far to scroll to bring a row into view, or null when it already is.
export function scrollToRow(index: number, rowHeight: number, offset: number, height: number): number | null {
  const top = index * rowHeight;
  if (top < offset) return top;
  const bottom = top + rowHeight;
  return bottom > offset + height ? bottom - height : null;
}
