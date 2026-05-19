import type { PreflightResult, WorkflowRun } from '../domain/types.js';
import { BookRepository } from '../storage/book.repository.js';
import { ModelService } from './model.service.js';

type WorkflowTaskType = Extract<WorkflowRun['type'], 'generate' | 'rewrite' | 'polish' | 'audit' | 'continuity-check' | 'hype-check'>;

export class PreflightService {
  constructor(
    private readonly books: BookRepository,
    private readonly models: ModelService
  ) {}

  async checkWorkflow(bookId: string, taskType: WorkflowTaskType): Promise<PreflightResult> {
    const [meta, chapters, characters, markdownCards, runs, resolvedModel] = await Promise.all([
      this.books.getBookMeta(bookId),
      this.books.getChapterIndex(bookId),
      this.books.getCharacters(bookId),
      this.books.getMarkdownCards(bookId),
      this.books.getWorkflowRuns(bookId),
      this.models.getResolvedDefaultModel()
    ]);

    const blockers: string[] = [];
    const warnings: string[] = [];
    const suggestions: string[] = [];

    if (!meta) {
      blockers.push('当前书籍不存在。');
    }

    if (!resolvedModel?.modelId) {
      blockers.push('还没有可用模型，请先在模型管理中添加并设置默认模型。');
    }

    if (runs.some((item) => item.status === 'running')) {
      blockers.push('已有工作流正在运行，请等待当前工作流结束。');
    }

    if (!chapters.length && taskType !== 'generate') {
      blockers.push('当前还没有章节，无法执行重写或润色。');
    }

    if (!characters.length) {
      warnings.push('当前没有角色卡，AI 生成时无法读取角色状态。');
      suggestions.push('先补充主要角色卡，会明显提升章节稳定性。');
    }

    if (!markdownCards.outline.trim()) {
      warnings.push('当前卷纲为空，生成下一章时容易跑偏。');
    }

    if (!markdownCards.summary.trim()) {
      warnings.push('当前 Summary 为空，连续创作时会缺少压缩记忆。');
    }

    if (!markdownCards.world.trim()) {
      warnings.push('当前世界观为空，设定约束会变弱。');
    }

    if (!markdownCards.rules.trim()) {
      warnings.push('当前规则设定为空，行为边界会变弱。');
    }

    if (!chapters.length) {
      suggestions.push('当前可以从空项目直接开始生成第一章。');
    }

    return {
      canProceed: blockers.length === 0,
      blockers,
      warnings,
      suggestions
    };
  }

  checkGenerate(bookId: string) {
    return this.checkWorkflow(bookId, 'generate');
  }

  checkRewrite(bookId: string) {
    return this.checkWorkflow(bookId, 'rewrite');
  }

  checkPolish(bookId: string) {
    return this.checkWorkflow(bookId, 'polish');
  }

  checkAudit(bookId: string) {
    return this.checkWorkflow(bookId, 'audit');
  }

  checkContinuity(bookId: string) {
    return this.checkWorkflow(bookId, 'continuity-check');
  }

  checkHype(bookId: string) {
    return this.checkWorkflow(bookId, 'hype-check');
  }
}
