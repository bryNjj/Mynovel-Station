import { create } from 'zustand';

type WorkbenchView =
  | 'chapter'
  | 'status'
  | 'world'
  | 'rules'
  | 'outline'
  | 'summary'
  | 'characters'
  | 'plotThreads'
  | 'chapterGoals'
  | 'templates'
  | 'report'
  | 'export'
  | 'postwriteSuggestions';

type WorkbenchStore = {
  activeView: WorkbenchView;
  selectedChapterId?: string;
  setActiveView: (view: WorkbenchView) => void;
  setSelectedChapterId: (chapterId?: string) => void;
};

export const useWorkbenchStore = create<WorkbenchStore>((set) => ({
  activeView: 'chapter',
  selectedChapterId: undefined,
  setActiveView: (activeView) => set({ activeView }),
  setSelectedChapterId: (selectedChapterId) => set({ selectedChapterId })
}));
