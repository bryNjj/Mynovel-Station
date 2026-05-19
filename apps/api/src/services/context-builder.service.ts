import type { ChapterGoalCard, ContextPreview, WorkflowPreviewResponse, WorkflowRun } from '../domain/types.js';
import { BookRepository } from '../storage/book.repository.js';
import { ModelService } from './model.service.js';
import { PreflightService } from './preflight.service.js';

const short = (value: string, size = 180) => value.replace(/\s+/g, ' ').trim().slice(0, size);

type PreviewTaskType = Extract<WorkflowRun['type'], 'generate' | 'rewrite' | 'polish' | 'audit' | 'continuity-check' | 'hype-check'>;

type BuildPreviewOptions = {
  requestedTargetWords?: number;
};

export class ContextBuilderService {
  constructor(
    private readonly books: BookRepository,
    private readonly models: ModelService,
    private readonly preflight: PreflightService
  ) {}

  private pickChapterGoal(chapterGoals: ChapterGoalCard[]) {
    return [...chapterGoals].reverse().find((item) => item.status === 'confirmed') ?? [...chapterGoals].reverse()[0];
  }

  private resolveTemplateName(taskType: PreviewTaskType) {
    switch (taskType) {
      case 'rewrite':
        return 'chapter_rewrite';
      case 'polish':
        return 'chapter_polish';
      case 'audit':
        return 'chapter_audit';
      case 'continuity-check':
        return 'continuity_check';
      case 'hype-check':
        return 'hype_check';
      default:
        return 'chapter_generate';
    }
  }

  private async buildPreview(bookId: string, taskType: PreviewTaskType, options?: BuildPreviewOptions): Promise<WorkflowPreviewResponse> {
    const preflight = await this.preflight.checkWorkflow(bookId, taskType);
    if (!preflight.canProceed) {
      return { preflight };
    }

    const [meta, chapters, characters, plotThreads, chapterGoals, markdownCards, templates, resolvedModel] = await Promise.all([
      this.books.getBookMeta(bookId),
      this.books.getChapterIndex(bookId),
      this.books.getCharacters(bookId),
      this.books.getPlotThreads(bookId),
      this.books.getChapterGoals(bookId),
      this.books.getMarkdownCards(bookId),
      this.books.getTemplates(bookId),
      this.models.getResolvedDefaultModel()
    ]);

    const currentEntry = chapters.find((item) => item.id === meta.currentChapterId) ?? chapters.at(-1);
    const previousEntry = currentEntry ? chapters[chapters.findIndex((item) => item.id === currentEntry.id) - 1] : undefined;
    const recentEntries = chapters.slice(-3).map((item) => ({ id: item.id, title: item.title, wordCount: item.wordCount }));
    const template = templates.find((item) => item.taskType === this.resolveTemplateName(taskType)) ?? templates[0];
    const chapterGoal = this.pickChapterGoal(chapterGoals);
    const effectiveTargetWordsPerChapter = taskType === 'generate'
      ? options?.requestedTargetWords ?? meta.targetWordsPerChapter
      : chapterGoal?.targetWords ?? meta.targetWordsPerChapter;

    const preview: ContextPreview = {
      meta: {
        id: meta.id,
        title: meta.title,
        genre: meta.genre,
        plannedChapters: meta.plannedChapters,
        targetWordsPerChapter: meta.targetWordsPerChapter
      },
      effectiveTargetWordsPerChapter,
      currentChapter: currentEntry ? { id: currentEntry.id, title: currentEntry.title, wordCount: currentEntry.wordCount } : undefined,
      previousChapter: previousEntry ? { id: previousEntry.id, title: previousEntry.title, wordCount: previousEntry.wordCount } : undefined,
      recentChapters: recentEntries,
      chapterGoal:
        taskType === 'generate' && chapterGoal
          ? { ...chapterGoal, targetWords: effectiveTargetWordsPerChapter }
          : chapterGoal,
      mainCharacters: characters
        .filter((item) => item.roleType === 'main')
        .slice(0, 5)
        .map((item) => ({ id: item.id, name: item.name, currentState: item.currentState })),
      characterCount: characters.length,
      unresolvedPlotThreads: plotThreads.filter((item) => item.status !== 'resolved').length,
      plotThreadSummary: plotThreads
        .filter((item) => item.status !== 'resolved')
        .slice(0, 8)
        .map((item) => ({ id: item.id, title: item.title, status: item.status })),
      statusSummary: short(markdownCards.status),
      worldSummary: short(markdownCards.world),
      rulesSummary: short(markdownCards.rules),
      outlineSummary: short(markdownCards.outline),
      summarySummary: short(markdownCards.summary),
      templateName: template?.name ?? taskType,
      model: resolvedModel
        ? { providerId: resolvedModel.provider.id, providerName: resolvedModel.provider.name, modelId: resolvedModel.modelId }
        : undefined
    };

    return { preflight, preview };
  }

  buildGeneratePreview(bookId: string, options?: BuildPreviewOptions) {
    return this.buildPreview(bookId, 'generate', options);
  }

  buildRewritePreview(bookId: string) {
    return this.buildPreview(bookId, 'rewrite');
  }

  buildPolishPreview(bookId: string) {
    return this.buildPreview(bookId, 'polish');
  }

  buildAuditPreview(bookId: string) {
    return this.buildPreview(bookId, 'audit');
  }

  buildContinuityPreview(bookId: string) {
    return this.buildPreview(bookId, 'continuity-check');
  }

  buildHypePreview(bookId: string) {
    return this.buildPreview(bookId, 'hype-check');
  }
}
