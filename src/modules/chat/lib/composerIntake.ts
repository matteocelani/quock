// Images reaching the composer from outside the field (Paste, a sticker, a drag from another app) and hardware-keyboard
// shortcuts.
// Native half: modules/composer-intake (iOS); where it is not built the module is null and nothing fires.

import { requireOptionalNativeModule } from "expo";

export interface IntakeImage {
  // A file in the app's cache, already written by the native side.
  uri: string;
  fileName: string;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
}

// A file dropped on the Mac's window or pasted from the Finder, copied into the app's cache.
export interface IntakeFile {
  uri: string;
  name: string;
  size: number;
  mimeType: string;
}

export interface IntakeRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

// ⌘N, ⌘F, and Esc or ⌘. (70-system behaviour spec).
export type KeyCommand = "newChat" | "searchChats" | "stopReply";

interface DropHoverEvent {
  isOver: boolean;
}

interface KeyCommandEvent {
  command: KeyCommand;
}

interface Subscription {
  remove: () => void;
}

interface ComposerIntakeModule {
  // Only while the composer's field is focused does a paste of an image go to the composer (any other field drops it), and
  // only then does Shift-Return on a hardware keyboard add a line break (Return itself sends).
  setPasteActive: (isActive: boolean) => void;
  // The composer's frame in window coordinates: a drag counts as over it inside this rectangle.
  setDropRegion: (x: number, y: number, width: number, height: number) => void;
  addListener(event: "onPasteImage" | "onDropImage", listener: (image: IntakeImage) => void): Subscription;
  addListener(event: "onDropFiles", listener: (drop: { files: readonly IntakeFile[] }) => void): Subscription;
  addListener(event: "onDropHover", listener: (hover: DropHoverEvent) => void): Subscription;
  addListener(event: "onKeyCommand", listener: (event: KeyCommandEvent) => void): Subscription;
}

const native = requireOptionalNativeModule<ComposerIntakeModule>("ComposerIntake");

export function setPasteActive(isActive: boolean): void {
  native?.setPasteActive(isActive);
}

export function setDropRegion(region: IntakeRegion): void {
  native?.setDropRegion(region.x, region.y, region.width, region.height);
}

export function onPasteImage(listener: (image: IntakeImage) => void): () => void {
  const sub = native?.addListener("onPasteImage", listener);
  return () => sub?.remove();
}

export function onDropImage(listener: (image: IntakeImage) => void): () => void {
  const sub = native?.addListener("onDropImage", listener);
  return () => sub?.remove();
}

export function onDropFiles(listener: (files: readonly IntakeFile[]) => void): () => void {
  const sub = native?.addListener("onDropFiles", (drop) => listener(drop.files));
  return () => sub?.remove();
}

export function onDropHover(listener: (isOver: boolean) => void): () => void {
  const sub = native?.addListener("onDropHover", (hover) => listener(hover.isOver));
  return () => sub?.remove();
}

export function onKeyCommand(listener: (command: KeyCommand) => void): () => void {
  const sub = native?.addListener("onKeyCommand", (event) => listener(event.command));
  return () => sub?.remove();
}
