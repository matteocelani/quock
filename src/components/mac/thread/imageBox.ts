export interface Size {
  width: number;
  height: number;
}

// A picture at its own shape, its longer side no longer than `side`; a square while its shape is not known.
export function imageBox(picture: Size | undefined, side: number): Size {
  if (picture === undefined || picture.width <= 0 || picture.height <= 0) return { width: side, height: side };
  const share = Math.min(1, side / Math.max(picture.width, picture.height));
  return { width: Math.round(picture.width * share), height: Math.round(picture.height * share) };
}
