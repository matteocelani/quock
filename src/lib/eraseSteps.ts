// Runs every step of a deletion whatever became of the others, and only then fails: what can go has to go, and nobody
// may be told that all is gone when it is not.
export async function runEveryStep(steps: readonly (() => unknown)[]): Promise<void> {
  const failures: unknown[] = [];
  for (const step of steps) {
    try {
      await step();
    } catch (err) {
      console.warn("eraseSteps: a step failed", err);
      failures.push(err);
    }
  }
  if (failures.length > 0) {
    throw new Error(`${failures.length} of ${steps.length} deletion steps failed`, { cause: failures[0] });
  }
}
