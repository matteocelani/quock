// Test-only: the phone's disk behind the slice of expo-file-system the chat uses. An app update changes `container`.

export const phone = { container: "", isFull: false };
export const disk = new Map<string, Uint8Array>();

const cacheUri = (): string => `${phone.container}/Library/Caches`;

class FakePath {
  readonly uri: string;
  constructor(...parts: (string | FakePath)[]) {
    this.uri = parts.map((part) => (typeof part === "string" ? part : part.uri).replace(/\/$/, "")).join("/");
  }
}

export class File extends FakePath {
  get exists(): boolean {
    return disk.has(this.uri);
  }
  private read(): Uint8Array {
    const data = disk.get(this.uri);
    if (data === undefined) throw new Error("path does not exist");
    return data;
  }
  async bytes(): Promise<Uint8Array> {
    return this.read();
  }
  // The real one asks to write as well, and a picker's copy of a read-only file is read-only.
  open(): never {
    throw new Error("Permission denied");
  }
  write(data: Uint8Array): void {
    if (phone.isFull) throw new Error("No space left on device");
    disk.set(this.uri, data);
  }
  move(to: File): void {
    disk.set(to.uri, disk.get(this.uri) ?? new Uint8Array());
    disk.delete(this.uri);
  }
  delete(): void {
    if (!disk.delete(this.uri)) throw new Error("path does not exist");
  }
}

export class Directory extends FakePath {
  get exists(): boolean {
    return [...disk.keys()].some((uri) => uri.startsWith(`${this.uri}/`));
  }
  create(): void {
    return undefined;
  }
  list(): (File | Directory)[] {
    const inside = [...disk.keys()].filter((uri) => uri.startsWith(`${this.uri}/`)).map((uri) => uri.slice(this.uri.length + 1).split("/"));
    const folders = new Set(inside.filter((path) => path.length > 1).map(([name = ""]) => name));
    return [
      ...inside.filter((path) => path.length === 1).map(([name = ""]) => new File(this, name)),
      ...[...folders].map((name) => new Directory(this, name)),
    ];
  }
  delete(): void {
    for (const uri of [...disk.keys()]) if (uri.startsWith(`${this.uri}/`)) disk.delete(uri);
  }
}

export const Paths = {
  get cache(): Directory {
    return new Directory(cacheUri());
  },
};

// The app installed over itself: every file is still there, under a container with another name.
export function moveContainer(to: string): void {
  const moved = [...disk].map(([uri, data]) => [uri.replace(phone.container, to), data] as const);
  disk.clear();
  for (const [uri, data] of moved) disk.set(uri, data);
  phone.container = to;
}
