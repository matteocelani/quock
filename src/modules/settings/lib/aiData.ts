// Display strings for the AI data sharing page.

// "March 14, 2026", fixed to English so it reads as the frame does; null before any consent was recorded.
export function formatAgreedOn(acceptedAt: number | null): string | null {
  if (acceptedAt === null) return null;
  return new Intl.DateTimeFormat("en-US", { dateStyle: "long" }).format(new Date(acceptedAt));
}
