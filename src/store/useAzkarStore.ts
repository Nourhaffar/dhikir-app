import { create } from 'zustand';

export type AzkarProgress = {
  progress: Record<number, number>; // azkar_id -> current_count
  increment: (azkarId: number) => void;
  setProgress: (azkarId: number, count: number) => void;
  resetProgress: () => void;
};

export const useAzkarStore = create<AzkarProgress>((set) => ({
  progress: {},

  increment: (azkarId: number) =>
    set((state) => ({
      progress: {
        ...state.progress,
        [azkarId]: (state.progress[azkarId] ?? 0) + 1,
      },
    })),

  setProgress: (azkarId: number, count: number) =>
    set((state) => ({
      progress: {
        ...state.progress,
        [azkarId]: count,
      },
    })),

  resetProgress: () => set({ progress: {} }),
}));

export default useAzkarStore;
