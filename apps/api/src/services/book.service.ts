import type { BookMeta, CreateBookInput, DashboardSummary } from '../domain/types.js';
import { BookRepository } from '../storage/book.repository.js';

export class BookService {
  constructor(private readonly repo: BookRepository) {}

  createBook(input: CreateBookInput): Promise<BookMeta> {
    return this.repo.createBook(input);
  }

  listBooks(): Promise<BookMeta[]> {
    return this.repo.listBooks();
  }

  getBookMeta(bookId: string): Promise<BookMeta> {
    return this.repo.getBookMeta(bookId);
  }

  async getDashboard(bookId: string): Promise<DashboardSummary> {
    const [meta, chapters, characters, plotThreads, runs] = await Promise.all([
      this.repo.getBookMeta(bookId),
      this.repo.getChapterIndex(bookId),
      this.repo.getCharacters(bookId),
      this.repo.getPlotThreads(bookId),
      this.repo.getWorkflowRuns(bookId)
    ]);

    const plotThreadCounts = {
      planned: plotThreads.filter((item) => item.status === 'planned').length,
      seeded: plotThreads.filter((item) => item.status === 'seeded').length,
      progressing: plotThreads.filter((item) => item.status === 'progressing').length,
      resolved: plotThreads.filter((item) => item.status === 'resolved').length
    };

    return {
      meta,
      unresolvedPlotThreads: plotThreads.filter((item) => item.status !== 'resolved').length,
      plotThreadCounts,
      mainCharacterSummaries: characters
        .filter((item) => item.roleType === 'main')
        .slice(0, 5)
        .map((item) => ({ id: item.id, name: item.name, currentState: item.currentState })),
      recentChapters: [...chapters].sort((a, b) => b.number - a.number).slice(0, 5),
      pendingAuditChapters: chapters.filter((item) => item.status !== 'audited').slice(-5),
      recentRuns: [...runs].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 8),
      recentFailedRuns: [...runs]
        .filter((item) => item.status === 'failed')
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
        .slice(0, 5)
    };
  }
}
