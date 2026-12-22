// An excerpt action is sent as a fresh user turn. The user may reword the INSTRUCTION in Settings; the excerpt is
// always appended by `excerptPrompt`, so an editable `{excerpt}` placeholder can never be lost.

// design: 70-system.html#System · excerpt turn sent
export function excerptPrompt(instruction: string, excerpt: string): string {
  return `${instruction}\n\n“${excerpt}”`;
}
