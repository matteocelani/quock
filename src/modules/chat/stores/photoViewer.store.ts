// The sent photo open in the full-screen viewer. The viewer is mounted once by the chat screen, so a thread row that
// scrolls away or is recycled cannot take an open photo with it.

import { create } from "zustand";

export interface ViewedPhoto {
  uri: string;
  filename: string;
  // When its message was sent, for the line under the name.
  sentAt: number;
}

interface PhotoViewerState {
  photo: ViewedPhoto | null;
  open: (photo: ViewedPhoto) => void;
  close: () => void;
}

export const usePhotoViewerStore = create<PhotoViewerState>((set) => ({
  photo: null,
  open: (photo: ViewedPhoto): void => {
    set({ photo });
  },
  close: (): void => {
    set({ photo: null });
  },
}));
