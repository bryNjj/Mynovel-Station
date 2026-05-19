import { create } from 'zustand';
export const useWorkbenchStore = create((set) => ({
    activeView: 'chapter',
    selectedChapterId: undefined,
    setActiveView: (activeView) => set({ activeView }),
    setSelectedChapterId: (selectedChapterId) => set({ selectedChapterId })
}));
