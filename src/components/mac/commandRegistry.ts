// Who answers a command of the menu bar. The parts on screen take their own (the thread its replies, the composer its
// menus); one that nobody takes does nothing, as a dimmed item would.

type CommandRunner = (id: string) => boolean;

const runners: CommandRunner[] = [];

export function registerMacCommands(run: CommandRunner): () => void {
  runners.push(run);
  return () => {
    const index = runners.indexOf(run);
    if (index !== -1) runners.splice(index, 1);
  };
}

// The newest part on screen is asked first.
export function runMacCommand(id: string): boolean {
  return [...runners].reverse().some((run) => run(id));
}
