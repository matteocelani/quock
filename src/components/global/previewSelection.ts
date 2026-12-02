// Dev previews only: a [start, length] range the first native text segment selects on mount, so the selection frames
// can be compared without a long-press. Null in the shipped app.

export const devPreviewSelection: { current: [number, number] | null } = {
  current: null,
};
