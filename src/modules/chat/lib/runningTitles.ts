// The chat titles local models are writing or have queued, of every chat. An engine runs one turn at a time, so a reply
// stops them first instead of waiting for them.

const running = new Set<AbortController>();

export function startTitle(): AbortController {
  const controller = new AbortController();
  running.add(controller);
  return controller;
}

export function endTitle(controller: AbortController): void {
  running.delete(controller);
}

export function stopTitles(): void {
  running.forEach((controller) => controller.abort());
}
