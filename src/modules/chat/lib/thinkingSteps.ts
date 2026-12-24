// Turns a model's reasoning into the named steps the timeline draws. Reasoning with no step names stays plain text.

import { MS_PER_SECOND } from "@/lib/constants/magic-numbers";

export interface ThinkingStep {
  title: string;
  // Paragraphs under the title, in order.
  lines: string[];
}

const BLOCK_BREAK = /\n{2,}/;
const BOLD_TITLE = /^\*\*([^*\n]+)\*\*:?$/;
const HEADING_TITLE = /^#{1,6}\s+([^\n]+)$/;

// A title is a block that is only a bold line or one heading line, the two ways models name a step.
function titleOf(block: string): string | null {
  const match = BOLD_TITLE.exec(block) ?? HEADING_TITLE.exec(block);
  if (match === null) return null;
  const title = match[1].replace(/[:.]+$/, "").trim();
  return title.length > 0 ? title : null;
}

// Null when the reasoning does not open with a step name: the timeline needs names, and a guessed one would be made up.
export function parseThinkingSteps(thinking: string): ThinkingStep[] | null {
  const blocks = thinking
    .split(BLOCK_BREAK)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);
  if (blocks.length === 0 || titleOf(blocks[0]) === null) return null;
  const steps: ThinkingStep[] = [];
  for (const block of blocks) {
    const title = titleOf(block);
    if (title !== null) steps.push({ title, lines: [] });
    else steps[steps.length - 1].lines.push(block);
  }
  return steps;
}

// Starts are recorded the moment each step's name lands; an unchanged count adds nothing.
export function extendStepStarts(
  starts: readonly number[],
  stepCount: number,
  now: number,
): number[] {
  if (stepCount <= starts.length) return [...starts];
  return [
    ...starts,
    ...Array.from({ length: stepCount - starts.length }, () => now),
  ];
}

// Whole seconds per finished step, null where no start was recorded (rows saved before this existed).
export function stepSeconds(
  starts: readonly number[],
  stepCount: number,
  endMs: number | null,
): (number | null)[] {
  return Array.from({ length: stepCount }, (_unused, index) => {
    const start = starts[index];
    const end = index + 1 < starts.length ? starts[index + 1] : endMs;
    if (start === undefined || end === null || end < start) return null;
    return Math.max(1, Math.round((end - start) / MS_PER_SECOND));
  });
}
