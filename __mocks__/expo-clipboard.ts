// Stub for `expo-clipboard`. The real module writes to the system pasteboard through a native binding that Jest
// does not load; a jest.fn lets a test assert what was copied.

export const setStringAsync = jest.fn(async (_text: string): Promise<boolean> => true);
