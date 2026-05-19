import type {
  ChapterGoalCard,
  CharacterCard,
  MarkdownCards,
  PlotThread,
  WorkbenchData
} from '../domain/types.js';
import { BookRepository } from '../storage/book.repository.js';

export class WorkbenchService {
  constructor(private readonly repo: BookRepository) {}

  async getWorkbenchData(bookId: string): Promise<WorkbenchData> {
    const [meta, chapters, characters, plotThreads, chapterGoals, markdownCards, templates, workflowRuns] = await Promise.all([
      this.repo.getBookMeta(bookId),
      this.repo.getChapterIndex(bookId),
      this.repo.getCharacters(bookId),
      this.repo.getPlotThreads(bookId),
      this.repo.getChapterGoals(bookId),
      this.repo.getMarkdownCards(bookId),
      this.repo.getTemplates(bookId),
      this.repo.getWorkflowRuns(bookId)
    ]);

    const currentChapterId = meta.currentChapterId ?? chapters.at(-1)?.id;
    const currentChapter = currentChapterId ? await this.getChapterDetail(bookId, currentChapterId) : undefined;

    return {
      meta,
      chapters,
      currentChapterId,
      currentChapter,
      characters,
      plotThreads,
      chapterGoals,
      markdownCards,
      templates,
      workflowRuns
    };
  }

  async getChapterDetail(bookId: string, chapterId: string) {
    const chapter = await this.repo.getChapterById(bookId, chapterId);
    if (!chapter) {
      throw new Error('章节不存在');
    }

    const content = await this.repo.getChapterContent(bookId, chapter.fileName);
    return { chapter, content };
  }

  createChapter(bookId: string, title?: string) {
    return this.repo.createChapter(bookId, title);
  }

  saveChapter(bookId: string, chapterId: string, content: string, title?: string) {
    return this.repo.saveChapterContent(bookId, chapterId, content, title);
  }

  saveCharacters(bookId: string, characters: CharacterCard[]) {
    return this.repo.saveCharacters(bookId, characters);
  }

  savePlotThreads(bookId: string, plotThreads: PlotThread[]) {
    return this.repo.savePlotThreads(bookId, plotThreads);
  }

  saveChapterGoals(bookId: string, chapterGoals: ChapterGoalCard[]) {
    return this.repo.saveChapterGoals(bookId, chapterGoals);
  }

  saveMarkdownCard(bookId: string, name: keyof MarkdownCards, content: string) {
    return this.repo.updateMarkdownCard(bookId, name, content);
  }

  listChapterVersions(bookId: string, chapterId: string) {
    return this.repo.listChapterVersions(bookId, chapterId);
  }

  getChapterVersionDetail(bookId: string, chapterId: string, versionId: string) {
    return this.repo.getChapterVersionDetail(bookId, chapterId, versionId);
  }

  restoreChapterVersion(bookId: string, chapterId: string, versionId: string) {
    return this.repo.restoreChapterVersion(bookId, chapterId, versionId);
  }

  deleteChapter(bookId: string, chapterId: string) {
    return this.repo.deleteChapter(bookId, chapterId);
  }
}
