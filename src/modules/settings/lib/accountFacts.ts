// Display strings for the Account page.

// The plan arrives as a bare word ("free", "pro"); null when the account carries none, so the row is not drawn.
export function formatPlanLabel(plan: string | undefined): string | null {
  const trimmed = plan?.trim() ?? "";
  if (trimmed.length === 0) return null;
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
}
