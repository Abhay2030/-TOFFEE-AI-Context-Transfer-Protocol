import { create } from 'zustand';
import type { StoredBundle } from '../../db/database';

export type LibraryBundle = StoredBundle;

interface LibraryState {
  bundles: LibraryBundle[];
  searchQuery: string;
  selectedTags: string[];
  isLoading: boolean;

  // Actions
  setBundles: (bundles: LibraryBundle[]) => void;
  addBundle: (bundle: LibraryBundle) => void;
  removeBundle: (id: string) => void;
  setSearchQuery: (query: string) => void;
  setSelectedTags: (tags: string[]) => void;
  setLoading: (loading: boolean) => void;
}

export const useLibraryStore = create<LibraryState>((set) => ({
  bundles: [],
  searchQuery: '',
  selectedTags: [],
  isLoading: false,

  setBundles: (bundles) => set({ bundles }),
  addBundle: (bundle) => set((s) => ({ bundles: [bundle, ...s.bundles] })),
  removeBundle: (id) => set((s) => ({ bundles: s.bundles.filter((b) => b.id !== id) })),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setSelectedTags: (selectedTags) => set({ selectedTags }),
  setLoading: (isLoading) => set({ isLoading }),
}));
