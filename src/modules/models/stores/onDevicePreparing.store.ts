// The on-device model being loaded for its first use, so the picker can show a spinner on its chip.

import { create } from "zustand";

interface OnDevicePreparingState {
  model: string | null;
  setModel: (model: string | null) => void;
}

export const useOnDevicePreparingStore = create<OnDevicePreparingState>(
  (set) => ({
    model: null,
    setModel: (model): void => set({ model }),
  }),
);
