import Dexie, { type Table } from 'dexie';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Settings } from './registry';

export type HistoryEntry = {
  id: string;
  filename: string;
  tool: string;
  output: string;
  inputSize: number;
  outputSize: number;
  time: number;
};
export type Workflow = { id: string; name: string; steps: { operation: string; settings: Settings }[] };

class FormaDatabase extends Dexie {
  history!: Table<HistoryEntry, string>;
  constructor() {
    super('forma');
    this.version(1).stores({ history: 'id, time' });
  }
}
export const db = new FormaDatabase();

type Preferences = {
  theme: 'dark' | 'light' | 'system';
  historyEnabled: boolean;
  favorites: string[];
  workflows: Workflow[];
  quality: number;
  setTheme: (theme: Preferences['theme']) => void;
  setHistory: (enabled: boolean) => void;
  setQuality: (quality: number) => void;
  toggleFavorite: (id: string) => void;
  saveWorkflow: (workflow: Workflow) => void;
  deleteWorkflow: (id: string) => void;
};

export const usePreferences = create<Preferences>()(persist(set => ({
  theme: 'light',
  historyEnabled: true,
  favorites: [],
  workflows: [],
  quality: 88,
  setTheme: theme => set({ theme }),
  setHistory: historyEnabled => set({ historyEnabled }),
  setQuality: quality => set({ quality }),
  toggleFavorite: id => set(state => ({ favorites: state.favorites.includes(id) ? state.favorites.filter(item => item !== id) : [...state.favorites, id] })),
  saveWorkflow: workflow => set(state => ({ workflows: [...state.workflows.filter(item => item.id !== workflow.id), workflow] })),
  deleteWorkflow: id => set(state => ({ workflows: state.workflows.filter(item => item.id !== id) })),
}), { name: 'forma-preferences' }));
