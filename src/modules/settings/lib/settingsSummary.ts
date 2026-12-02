// Pure value strings for the Settings rows that open a drill pane.

// How many of the two excerpt instructions the user reworded; null means the shipped wording.
export function countCustomInstructions(
  deepDive: string | null,
  webSearch: string | null,
): number {
  return (deepDive !== null ? 1 : 0) + (webSearch !== null ? 1 : 0);
}

export function formatCustomCount(count: number): string {
  return count === 0 ? "Default" : `${count} custom`;
}

export function formatMemoryValue(isEnabled: boolean): string {
  return isEnabled ? "On" : "Off";
}

export function formatFactCount(count: number, max: number): string {
  return `${count} of ${max}`;
}
