import { create } from 'zustand';
import { db, setAppAnalyseValue } from '../db/database';

interface AnalyseValueRow {
  value: string | null;
}

export interface DhikrState {
  istigfar: number;
  salawat: number;
  loadToday: () => void;
  increment: () => void;
  reset: () => void;
  incrementSalawat: () => void;
  resetSalawat: () => void;
}

function getTodayKey(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseAnalyseCount(row: AnalyseValueRow | null): number {
  const parsed = Number(row?.value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

export const useStore = create<DhikrState>((set, get) => ({
  istigfar: 0,
  salawat: 0,

  loadToday: () => {
    const today = getTodayKey();
    const istigfarRow = db.getFirstSync<AnalyseValueRow>(
      'SELECT value FROM app_analyse WHERE date = ? AND key = ?',
      [today, 'istigfar']
    );
    const salawatRow = db.getFirstSync<AnalyseValueRow>(
      'SELECT value FROM app_analyse WHERE date = ? AND key = ?',
      [today, 'salawat']
    );

    set({
      istigfar: parseAnalyseCount(istigfarRow),
      salawat: parseAnalyseCount(salawatRow),
    });
  },

  increment: () => {
    const nextCount = get().istigfar + 1;
    setAppAnalyseValue(getTodayKey(), 'istigfar', String(nextCount));
    set({ istigfar: nextCount });
  },

  reset: () => {
    setAppAnalyseValue(getTodayKey(), 'istigfar', '0');
    set({ istigfar: 0 });
  },

  incrementSalawat: () => {
    const nextCount = get().salawat + 1;
    setAppAnalyseValue(getTodayKey(), 'salawat', String(nextCount));
    set({ salawat: nextCount });
  },

  resetSalawat: () => {
    setAppAnalyseValue(getTodayKey(), 'salawat', '0');
    set({ salawat: 0 });
  },
}));

export default useStore;
