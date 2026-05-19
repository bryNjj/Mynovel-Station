import { nanoid } from 'nanoid';
import type { PromptTemplate, WorkflowChapterResponse, WorkflowRun, WorkflowStep } from '../domain/types.js';
import { BookRepository } from '../storage/book.repository.js';
import { paths, writeJson } from '../storage/file-store.js';
import { ContextBuilderService } from './context-builder.service.js';
import { ModelService } from './model.service.js';
import { ReportService } from './report.service.js';
import { WorkflowCancelledError, isAbortError, workflowRuns } from './workflow-run.service.js';
import { WorkbenchService } from './workbench.service.js';

type ChapterWorkflowTask = Extract<WorkflowRun['type'], 'generate' | 'rewrite' | 'polish'>;

const createSteps = (taskType: ChapterWorkflowTask): WorkflowStep[] => {
  const labels =
    taskType === 'generate'
      ? ['防跑偏预检', '读取书籍元信息', '读取章节索引', '读取当前章与最近章节', '读取章节目标卡', '读取角色卡与设定资料', '读取提示词模板', '组装上下文', '保存上下文快照', '调用模型', '保存新章节', '创建版本记录', '更新工作流记录']
      : ['防跑偏预检', '读取书籍元信息', '读取章节索引', '读取当前章与最近章节', '读取章节目标卡', '读取角色卡与设定资料', '读取提示词模板', '组装上下文', '保存上下文快照', '备份当前版本', '调用模型', '写回当前章节', '创建版本记录', '更新工作流记录'];

  return labels.map((label, index) => ({ key: `step-${index + 1}`, label, status: 'pending' }));
};

const toJsonBlock = (value: unknown) => JSON.stringify(value, null, 2);
const short = (value: string, size = 220) => value.replace(/\s+/g, ' ').trim().slice(0, size);

const resolveRunningStepIndex = (run: WorkflowRun) => {
  const runningIndex = run.steps.findIndex((step) => step.status === 'running');
  if (runningIndex !== -1) {
    return runningIndex;
  }
  return Math.min(run.stepIndex, Math.max(run.steps.length - 1, 0));
};

export class GenerateWorkflowService {
  constructor(
    private readonly books: BookRepository,
    private readonly models: ModelService,
    private readonly contextBuilder: ContextBuilderService,
    private readonly workbench: WorkbenchService,
    private readonly reports: ReportService
  ) {}

  private resolveTemplateTaskType(taskType: ChapterWorkflowTask): PromptTemplate['taskType'] {
    switch (taskType) {
      case 'rewrite':
        return 'chapter_rewrite';
      case 'polish':
        return 'chapter_polish';
      default:
        return 'chapter_generate';
    }
  }

  private resolveTemplateNote(taskType: ChapterWorkflowTask) {
    switch (taskType) {
      case 'rewrite':
        return 'AI 重写版本';
      case 'polish':
        return 'AI 润色版本';
      default:
        return 'AI 生成初始版本';
    }
  }

  private resolveVersionSource(taskType: ChapterWorkflowTask) {
    switch (taskType) {
      case 'rewrite':
        return 'ai_rewrite';
      case 'polish':
        return 'ai_polish';
      default:
        return 'ai_generate';
    }
  }

  private async loadTemplate(bookId: string, taskType: ChapterWorkflowTask): Promise<PromptTemplate> {
    const templates = await this.books.getTemplates(bookId);
    return templates.find((item) => item.taskType === this.resolveTemplateTaskType(taskType)) ?? templates[0];
  }

  private markStep(steps: WorkflowStep[], index: number, status: WorkflowStep['status'], message?: string) {
    steps[index] = {
      ...steps[index],
      status,
      message,
      startedAt: steps[index].startedAt ?? new Date().toISOString(),
      finishedAt: status === 'running' ? undefined : new Date().toISOString()
    };
  }

  private async saveSnapshot(bookId: string, runId: string, snapshot: unknown) {
    const snapshotPath = `${paths.booksDir}/${bookId}/workflow/context_snapshots/${runId}.json`;
    await writeJson(snapshotPath, snapshot);
    return snapshotPath;
  }

  private async buildPrompt(
    bookId: string,
    taskType: ChapterWorkflowTask,
    preview:
      | WorkflowChapterResponse['preview']
      | NonNullable<Awaited<ReturnType<ContextBuilderService['buildGeneratePreview']>>['preview']>
  ) {
    const [meta, chapters, characters, plotThreads, chapterGoals, markdownCards, template] = await Promise.all([
      this.books.getBookMeta(bookId),
      this.books.getChapterIndex(bookId),
      this.books.getCharacters(bookId),
      this.books.getPlotThreads(bookId),
      this.books.getChapterGoals(bookId),
      this.books.getMarkdownCards(bookId),
      this.loadTemplate(bookId, taskType)
    ]);

    const currentEntry = chapters.find((item) => item.id === meta.currentChapterId) ?? chapters.at(-1);
    const previousEntry = currentEntry ? chapters[chapters.findIndex((item) => item.id === currentEntry.id) - 1] : undefined;
    const currentChapter = currentEntry ? await this.books.getChapterContent(bookId, currentEntry.fileName) : '';
    const previousChapter = previousEntry ? await this.books.getChapterContent(bookId, previousEntry.fileName) : '';
    const recentChapters = await Promise.all(
      chapters.slice(-3).map(async (item) => ({ title: item.title, content: await this.books.getChapterContent(bookId, item.fileName) }))
    );
    const currentChapterGoal = currentEntry
      ? [...chapterGoals].reverse().find((item) => item.chapterId === currentEntry.id || item.chapterNumber === currentEntry.number)
      : undefined;
    const activeChapterGoal =
      preview.chapterGoal ??
      currentChapterGoal ??
      [...chapterGoals].reverse().find((item) => item.status === 'confirmed' || item.status === 'used') ??
      chapterGoals.at(-1);
    const unresolvedPlotThreads = plotThreads.filter((item) => item.status !== 'resolved');
    const prioritizedThreads = unresolvedPlotThreads.filter(
      (item) =>
        activeChapterGoal?.mustAdvanceThreads.includes(item.id) ||
        activeChapterGoal?.mustAdvanceThreads.includes(item.title) ||
        activeChapterGoal?.mustResolveThreads.includes(item.id) ||
        activeChapterGoal?.mustResolveThreads.includes(item.title)
    );
    const continuityBrief = {
      previousChapterSummary: short(previousChapter, 260),
      currentChapterSummary: short(currentChapter, 260),
      unresolvedPlotThreads: unresolvedPlotThreads.slice(0, 12).map((item) => ({
        id: item.id,
        title: item.title,
        status: item.status,
        description: item.description,
        notes: item.notes,
        relatedChapterIds: item.relatedChapterIds
      })),
      mustAdvanceThreads: prioritizedThreads.map((item) => item.title),
      mustResolveThreads:
        unresolvedPlotThreads
          .filter((item) => activeChapterGoal?.mustResolveThreads.includes(item.id) || activeChapterGoal?.mustResolveThreads.includes(item.title))
          .map((item) => item.title),
      activeGoal: activeChapterGoal
        ? {
            title: activeChapterGoal.title,
            plotGoal: activeChapterGoal.plotGoal,
            conflictGoal: activeChapterGoal.conflictGoal,
            emotionGoal: activeChapterGoal.emotionGoal,
            endingHook: activeChapterGoal.endingHook,
            requiredInfo: activeChapterGoal.requiredInfo,
            forbiddenContent: activeChapterGoal.forbiddenContent
          }
        : null,
      statusCard: markdownCards.status,
      summary: markdownCards.summary
    };

    const basePrompt = template.userPrompt
      .replace('{{bookMeta}}', toJsonBlock(meta))
      .replace('{{chapterIndex}}', toJsonBlock(chapters))
      .replace('{{currentChapter}}', currentChapter)
      .replace('{{previousChapter}}', previousChapter)
      .replace('{{recentChapters}}', toJsonBlock(recentChapters))
      .replace('{{chapterGoal}}', toJsonBlock(preview.chapterGoal ?? null))
      .replace('{{characters}}', toJsonBlock(characters))
      .replace('{{statusCard}}', markdownCards.status)
      .replace('{{plotThreads}}', toJsonBlock(plotThreads))
      .replace('{{world}}', markdownCards.world)
      .replace('{{rules}}', markdownCards.rules)
      .replace('{{outline}}', markdownCards.outline)
      .replace('{{summary}}', markdownCards.summary);

    const continuityRules =
      taskType === 'generate'
        ? `\n\n【章节连续性硬约束】\n- 这是同一本小说的连续下一章，不是全新短篇，不要另起炉灶。\n- 必须直接承接上一章或当前章节末尾尚未收束的事件、冲突、情绪和行动。\n- 同一个核心事件可以连续占用多个章节，本章不必强行把所有事情一次写完。\n- 当一个事件仍处在升级、发酵、对峙、追查、筹备、爆发或收尾阶段时，应只推进到当前章节最有张力的一段，并把后续部分留给下一章继续展开。\n- 优先推进状态卡、Summary、伏笔池里已经存在的主线，不要把已有伏笔丢开不管。\n- 若本章需要埋新伏笔，也必须服务于当前主线，并在正文中自然埋下可供后续回收的线索。\n- 如果目标卡指定了必须推进或回收的伏笔，正文里必须体现推进、加压或回收结果。\n- 结尾优先使用“事件尚未结束但张力更高”的停点，而不是机械开启新的时间节点。\n- 章节结尾要给下一章留下明确承接点，形成未完待续感和继续阅读欲望。\n- 只输出章节正文，不要附加说明。\n\n【必须承接的连续性上下文】\n${toJsonBlock(continuityBrief)}`
        : '';

    const prompt =
      taskType === 'generate'
        ? `${basePrompt}\n\n【本次生成字数要求】\n- 本章目标字数约 ${preview.effectiveTargetWordsPerChapter} 字。\n- 允许少量浮动，但不能明显超出或明显不足。\n- 若书籍默认字数、章节目标卡字数与本次设置不一致，以本次目标字数为准。${continuityRules}`
        : basePrompt;

    return { meta, chapters, template, prompt, currentEntry };
  }

  private async executeTask(
    bookId: string,
    taskType: ChapterWorkflowTask,
    input: { userCommand?: string; requestedTitle?: string; requestedTargetWords?: number }
  ): Promise<WorkflowChapterResponse> {
    const previewResult =
      taskType === 'rewrite'
        ? await this.contextBuilder.buildRewritePreview(bookId)
        : taskType === 'polish'
          ? await this.contextBuilder.buildPolishPreview(bookId)
          : await this.contextBuilder.buildGeneratePreview(bookId, { requestedTargetWords: input.requestedTargetWords });

    if (!previewResult.preflight.canProceed || !previewResult.preview) {
      throw new Error(previewResult.preflight.blockers.join('；') || '当前无法执行章节工作流');
    }

    const preview = previewResult.preview;
    const steps = createSteps(taskType);
    const run: WorkflowRun = {
      id: `run-${nanoid(8)}`,
      bookId,
      type: taskType,
      status: 'running',
      startedAt: new Date().toISOString(),
      userCommand:
        input.userCommand ??
        (taskType === 'rewrite' ? '重写本章' : taskType === 'polish' ? '润色本章' : '写下一章'),
      stepIndex: 0,
      steps,
      templateId: this.resolveTemplateTaskType(taskType)
    };
    const controller = workflowRuns.createAbortController(run.id);
    await workflowRuns.saveRun(bookId, run);

    const advance = async (index: number, status: WorkflowStep['status'], message?: string) => {
      this.markStep(steps, index, status, message);
      run.steps = [...steps];
      run.stepIndex = index;
      await workflowRuns.saveRun(bookId, run);
    };

    try {
      await advance(0, 'completed');
      await advance(1, 'completed');

      const { template, prompt, currentEntry } = await this.buildPrompt(bookId, taskType, preview);
      await workflowRuns.throwIfCancellationRequested(run);
      const resolvedModel = await this.models.getResolvedDefaultModel();

      await advance(2, 'completed');
      await advance(3, 'completed');
      await advance(4, 'completed', preview.chapterGoal ? `使用目标卡：${preview.chapterGoal.title || '未命名目标卡'}` : '未找到已确认目标卡');
      await advance(5, 'completed');
      await advance(6, 'completed', template.name);
      await advance(7, 'completed');

      run.modelId = resolvedModel?.modelId;
      const snapshot = {
        runId: run.id,
        createdAt: new Date().toISOString(),
        preview,
        prompt,
        taskType,
        model: resolvedModel ? { providerId: resolvedModel.provider.id, providerName: resolvedModel.provider.name, modelId: resolvedModel.modelId } : null
      };
      const snapshotPath = await this.saveSnapshot(bookId, run.id, snapshot);
      await advance(8, 'completed', snapshotPath);
      await workflowRuns.throwIfCancellationRequested(run);

      if (!resolvedModel?.provider || !resolvedModel.modelId) {
        throw new Error('未找到默认模型');
      }

      if (taskType !== 'generate') {
        if (!currentEntry) {
          throw new Error('当前没有可重写或润色的章节');
        }
        await workflowRuns.throwIfCancellationRequested(run);
        const currentContent = await this.books.getChapterContent(bookId, currentEntry.fileName);
        await this.books.createChapterVersion(bookId, currentEntry.id, currentContent, {
          source: taskType === 'rewrite' ? 'backup_before_rewrite' : 'backup_before_polish',
          modelId: resolvedModel.modelId,
          templateId: template.taskType,
          userCommand: run.userCommand,
          note: taskType === 'rewrite' ? '重写前自动备份' : '润色前自动备份'
        });
        await advance(9, 'completed');
        await workflowRuns.throwIfCancellationRequested(run);
      }

      const modelStepIndex = taskType === 'generate' ? 9 : 10;
      await advance(modelStepIndex, 'running');
      const response = await fetch(`${resolvedModel.provider.apiBase.replace(/\/+$/g, '')}/v1/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${resolvedModel.provider.apiKey}`
        },
        body: JSON.stringify({
          model: resolvedModel.modelId,
          messages: [
            { role: 'system', content: template.systemPrompt },
            { role: 'user', content: prompt }
          ],
          temperature: 0.8
        }),
        signal: controller.signal
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(text || `模型调用失败: ${response.status}`);
      }

      const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
      const content = data.choices?.[0]?.message?.content?.trim();
      if (!content) {
        throw new Error('模型没有返回正文内容');
      }

      await workflowRuns.throwIfCancellationRequested(run);
      await advance(modelStepIndex, 'completed');

      let savedChapter;
      if (taskType === 'generate') {
        await workflowRuns.throwIfCancellationRequested(run);
        const chapter = await this.workbench.createChapter(bookId, input.requestedTitle || preview.chapterGoal?.title || undefined);
        await workflowRuns.throwIfCancellationRequested(run);
        savedChapter = await this.workbench.saveChapter(bookId, chapter.id, content, input.requestedTitle || preview.chapterGoal?.title || chapter.title);
        run.chapterId = savedChapter.id;
        await advance(10, 'completed', savedChapter.id);
      } else {
        if (!currentEntry) {
          throw new Error('当前没有可写回的章节');
        }
        await workflowRuns.throwIfCancellationRequested(run);
        savedChapter = await this.workbench.saveChapter(bookId, currentEntry.id, content, currentEntry.title);
        run.chapterId = savedChapter.id;
        await advance(11, 'completed', savedChapter.id);
      }

      await workflowRuns.throwIfCancellationRequested(run);
      await this.books.createChapterVersion(bookId, savedChapter.id, content, {
        source: this.resolveVersionSource(taskType),
        modelId: run.modelId,
        templateId: template.taskType,
        userCommand: run.userCommand,
        note: this.resolveTemplateNote(taskType)
      });
      await advance(taskType === 'generate' ? 11 : 12, 'completed');

      run.status = 'completed';
      run.finishedAt = new Date().toISOString();
      delete run.error;
      await advance(taskType === 'generate' ? 12 : 13, 'completed');
      await workflowRuns.saveRun(bookId, run);

      const postwrite = await this.reports.runAutomaticPostwrite(bookId, savedChapter.id, taskType);

      return {
        run,
        preview,
        chapter: {
          chapter: savedChapter,
          content
        },
        postwrite
      };
    } catch (error) {
      if (error instanceof WorkflowCancelledError || isAbortError(error)) {
        await workflowRuns.cancelRun(bookId, run.id, error instanceof Error ? error.message : '用户终止工作流');
        throw error;
      }

      const stepIndex = resolveRunningStepIndex(run);
      const message = error instanceof Error ? error.message : '章节工作流执行失败';
      run.status = 'failed';
      run.finishedAt = new Date().toISOString();
      run.error = { step: run.steps[stepIndex]?.label ?? '未知步骤', message };
      this.markStep(steps, stepIndex, 'failed', message);
      run.steps = [...steps];
      run.stepIndex = stepIndex;
      await workflowRuns.saveRun(bookId, run);
      throw error;
    } finally {
      workflowRuns.release(run.id);
    }
  }

  generateNextChapter(bookId: string, input: { userCommand?: string; requestedTitle?: string }) {
    return this.executeTask(bookId, 'generate', input);
  }

  rewriteChapter(bookId: string, input: { userCommand?: string }) {
    return this.executeTask(bookId, 'rewrite', input);
  }

  polishChapter(bookId: string, input: { userCommand?: string }) {
    return this.executeTask(bookId, 'polish', input);
  }
}
