// The toast's look, shared by the queue (lib/stores/toast.store) and the capsule that draws it (patterns/Toast).

export type ToastTone = "info" | "success" | "warning" | "error";
// A glyph that names the toast's subject instead of its tone (the bell on the notifications ask).
export type ToastGlyph = "bellRing";
