import path from 'node:path';
import { nanoid } from 'nanoid';
import type {
  ChapterGoalCard,
  CharacterCard,
  PlotThread,
  PostwriteBatchResult,
  PostwriteSuggestion,
  PostwriteSuggestionActionResult,
  PostwriteSuggestionApplyInput,
  PostwriteSuggestionRejectInput,
  PromptTemplate,
  ReportRecord,
  WorkflowRun,
  WorkflowStep
} from '../domain/types.js';
import { BookRepository } from '../storage/book.repository.js';
import { paths, writeJson, writeText } from '../storage/file-store.js';
import { ContextBuilderService } from './context-builder.service.js';
import { ModelService } from './model.service.js';
import { WorkflowCancelledError, isAbortError, workflowRuns } from './workflow-run.service.js';

const short = (value: string, size = 180) => value.replace(/\s+/g, ' ').trim().slice(0, size);
const toJsonBlock = (value: unknown) => JSON.stringify(value, null, 2);

type ReportTaskType = ReportRecord['type'];

type ReportContext = {
  meta: Awaited<ReturnType<BookRepository['getBookMeta']>>;
  chapters: Awaited<ReturnType<BookRepository['getChapterIndex']>>;
  characters: Awaited<ReturnType<BookRepository['getCharacters']>>;
  plotThreads: Awaited<ReturnType<BookRepository['getPlotThreads']>>;
  chapterGoals: ChapterGoalCard[];
  markdownCards: Awaited<ReturnType<BookRepository['getMarkdownCards']>>;
  current?: Awaited<ReturnType<BookRepository['getChapterIndex']>>[number];
  currentContent: string;
  previous?: Awaited<ReturnType<BookRepository['getChapterIndex']>>[number];
  previousContent: string;
  recentChapters: Array<{ title: string; content: string }>;
};

export class ReportService {
  constructor(
    private readonly books: BookRepository,
    private readonly models: ModelService,
    private readonly contextBuilder: ContextBuilderService
  ) {}

  private async buildContext(bookId: string, chapterId?: string): Promise<ReportContext> {
    const [meta, chapters, characters, plotThreads, chapterGoals, markdownCards] = await Promise.all([
      this.books.getBookMeta(bookId),
      this.books.getChapterIndex(bookId),
      this.books.getCharacters(bookId),
      this.books.getPlotThreads(bookId),
      this.books.getChapterGoals(bookId),
      this.books.getMarkdownCards(bookId)
    ]);

    const current = chapterId ? chapters.find((item) => item.id === chapterId) : chapters.find((item) => item.id === meta.currentChapterId) ?? chapters.at(-1);
    const currentContent = current ? await this.books.getChapterContent(bookId, current.fileName) : '';
    const previous = current ? chapters[chapters.findIndex((item) => item.id === current.id) - 1] : undefined;
    const previousContent = previous ? await this.books.getChapterContent(bookId, previous.fileName) : '';
    const recentChapters = await Promise.all(
      chapters.slice(-3).map(async (item) => ({ title: item.title, content: await this.books.getChapterContent(bookId, item.fileName) }))
    );

    return { meta, chapters, characters, plotThreads, chapterGoals, markdownCards, current, currentContent, previous, previousContent, recentChapters };
  }

  private resolvePromptTaskType(type: ReportTaskType): PromptTemplate['taskType'] {
    switch (type) {
      case 'continuity-check':
        return 'continuity_check';
      case 'hype-check':
        return 'hype_check';
      default:
        return 'chapter_audit';
    }
  }

  private resolveWorkflowType(type: ReportTaskType): Extract<WorkflowRun['type'], 'audit' | 'continuity-check' | 'hype-check'> {
    return type;
  }

  private resolvePreview(type: ReportTaskType, bookId: string) {
    switch (type) {
      case 'continuity-check':
        return this.contextBuilder.buildContinuityPreview(bookId);
      case 'hype-check':
        return this.contextBuilder.buildHypePreview(bookId);
      default:
        return this.contextBuilder.buildAuditPreview(bookId);
    }
  }

  private resolveTitle(type: ReportTaskType, chapterTitle?: string) {
    switch (type) {
      case 'continuity-check':
        return `连续性检查 ${chapterTitle ?? ''}`.trim();
      case 'hype-check':
        return `爽点检测 ${chapterTitle ?? ''}`.trim();
      default:
        return `审计 ${chapterTitle ?? ''}`.trim();
    }
  }

  private resolveRunUserCommand(type: ReportTaskType) {
    switch (type) {
      case 'continuity-check':
        return '检查连续性';
      case 'hype-check':
        return '爽点 / 期待点检测';
      default:
        return '审计本章';
    }
  }

  private createReportRun(bookId: string, chapterId: string | undefined, type: ReportTaskType): WorkflowRun {
    const labels = ['防跑偏预检', '读取书籍与章节上下文', '读取角色卡与设定资料', '读取提示词模板', '组装上下文', '保存上下文快照', '调用模型', '写入本地报告', '更新工作流记录'];
    return {
      id: `run-${nanoid(8)}`,
      bookId,
      chapterId,
      type: this.resolveWorkflowType(type),
      status: 'running',
      startedAt: new Date().toISOString(),
      userCommand: this.resolveRunUserCommand(type),
      stepIndex: 0,
      steps: labels.map((label, index) => ({ key: `step-${index + 1}`, label, status: 'pending' }))
    };
  }

  private createPostwriteRun(bookId: string, chapterId: string | undefined, userCommand: string): WorkflowRun {
    const steps: WorkflowStep[] = [
      { key: 'step-1', label: '读取写后建议', status: 'completed', startedAt: new Date().toISOString(), finishedAt: new Date().toISOString() },
      { key: 'step-2', label: '写回本地资料', status: 'pending' },
      { key: 'step-3', label: '更新工作流记录', status: 'pending' }
    ];

    return {
      id: `run-${nanoid(8)}`,
      bookId,
      chapterId,
      type: 'postwrite-update',
      status: 'running',
      startedAt: new Date().toISOString(),
      userCommand,
      stepIndex: 0,
      steps
    };
  }

  private markRunStep(run: WorkflowRun, index: number, status: WorkflowStep['status'], message?: string) {
    run.steps[index] = {
      ...run.steps[index],
      status,
      message,
      startedAt: run.steps[index].startedAt ?? new Date().toISOString(),
      finishedAt: status === 'running' ? undefined : new Date().toISOString()
    };
    run.stepIndex = index;
  }

  private async saveRun(bookId: string, run: WorkflowRun) {
    await workflowRuns.saveRun(bookId, run);
  }

  private async saveSnapshot(bookId: string, runId: string, snapshot: unknown) {
    const snapshotPath = path.join(paths.booksDir, bookId, 'workflow', 'context_snapshots', `${runId}.json`);
    await writeJson(snapshotPath, snapshot);
    return snapshotPath;
  }

  private async loadTemplate(bookId: string, type: ReportTaskType): Promise<PromptTemplate> {
    const templates = await this.books.getTemplates(bookId);
    return templates.find((item) => item.taskType === this.resolvePromptTaskType(type)) ?? templates[0];
  }

  private buildPrompt(template: PromptTemplate, ctx: ReportContext) {
    return template.userPrompt
      .replace('{{bookMeta}}', toJsonBlock(ctx.meta))
      .replace('{{chapterIndex}}', toJsonBlock(ctx.chapters))
      .replace('{{currentChapter}}', ctx.currentContent)
      .replace('{{previousChapter}}', ctx.previousContent)
      .replace('{{recentChapters}}', toJsonBlock(ctx.recentChapters))
      .replace('{{chapterGoal}}', 'null')
      .replace('{{characters}}', toJsonBlock(ctx.characters))
      .replace('{{statusCard}}', ctx.markdownCards.status)
      .replace('{{plotThreads}}', toJsonBlock(ctx.plotThreads))
      .replace('{{world}}', ctx.markdownCards.world)
      .replace('{{rules}}', ctx.markdownCards.rules)
      .replace('{{outline}}', ctx.markdownCards.outline)
      .replace('{{summary}}', ctx.markdownCards.summary)
      .replace('{{userCommand}}', this.resolveRunUserCommand(this.resolveWorkflowTypeToReportType(template.taskType)));
  }

  private resolveWorkflowTypeToReportType(taskType: PromptTemplate['taskType']): ReportTaskType {
    switch (taskType) {
      case 'continuity_check':
        return 'continuity-check';
      case 'hype_check':
        return 'hype-check';
      default:
        return 'audit';
    }
  }

  private async writeReport(bookId: string, type: ReportTaskType, chapterId: string | undefined, title: string, content: string) {
    const id = `${type}-${nanoid(8)}`;
    const createdAt = new Date().toISOString();
    const fileName = `${id}.md`;
    const dir =
      type === 'audit'
        ? path.join(paths.booksDir, bookId, 'audit')
        : type === 'continuity-check'
          ? path.join(paths.booksDir, bookId, 'audit', 'continuity-checks')
          : path.join(paths.booksDir, bookId, 'audit', 'hype-checks');
    await writeText(path.join(dir, fileName), content);
    return { id, type, chapterId, title, fileName, createdAt, content } satisfies ReportRecord;
  }

  private async executeAiReport(type: ReportTaskType, bookId: string, chapterId?: string): Promise<ReportRecord> {
    const previewResult = await this.resolvePreview(type, bookId);
    if (!previewResult.preflight.canProceed || !previewResult.preview) {
      throw new Error(previewResult.preflight.blockers.join('；') || '当前无法执行报告工作流');
    }

    const run = this.createReportRun(bookId, chapterId, type);
    const controller = workflowRuns.createAbortController(run.id);
    await this.saveRun(bookId, run);

    try {
      this.markRunStep(run, 0, 'completed');
      await this.saveRun(bookId, run);

      const ctx = await this.buildContext(bookId, chapterId);
      this.markRunStep(run, 1, 'completed', ctx.current?.title ?? '当前章节');
      this.markRunStep(run, 2, 'completed', `${ctx.characters.length} 个角色 / ${ctx.plotThreads.length} 条伏笔`);
      await this.saveRun(bookId, run);

      const template = await this.loadTemplate(bookId, type);
      this.markRunStep(run, 3, 'completed', template.name);
      await this.saveRun(bookId, run);

      const prompt = this.buildPrompt(template, ctx);
      this.markRunStep(run, 4, 'completed');
      await this.saveRun(bookId, run);
      await workflowRuns.throwIfCancellationRequested(run);

      const resolvedModel = await this.models.getResolvedDefaultModel();
      if (!resolvedModel?.provider || !resolvedModel.modelId) {
        throw new Error('未找到默认模型');
      }
      run.modelId = resolvedModel.modelId;
      run.templateId = template.taskType;

      const snapshotPath = await this.saveSnapshot(bookId, run.id, {
        runId: run.id,
        createdAt: new Date().toISOString(),
        type,
        preview: previewResult.preview,
        prompt,
        model: {
          providerId: resolvedModel.provider.id,
          providerName: resolvedModel.provider.name,
          modelId: resolvedModel.modelId
        }
      });
      this.markRunStep(run, 5, 'completed', snapshotPath);
      await this.saveRun(bookId, run);
      await workflowRuns.throwIfCancellationRequested(run);

      this.markRunStep(run, 6, 'running');
      await this.saveRun(bookId, run);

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
          temperature: 0.4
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
        throw new Error('模型没有返回报告内容');
      }

      await workflowRuns.throwIfCancellationRequested(run);
      this.markRunStep(run, 6, 'completed');
      await workflowRuns.throwIfCancellationRequested(run);
      const report = await this.writeReport(bookId, type, ctx.current?.id, this.resolveTitle(type, ctx.current?.title), content);
      this.markRunStep(run, 7, 'completed', report.fileName);
      this.markRunStep(run, 8, 'completed', report.id);
      run.status = 'completed';
      run.finishedAt = new Date().toISOString();
      run.resultRefs = [path.join('audit', report.fileName)];
      delete run.error;
      await this.saveRun(bookId, run);

      return report;
    } catch (error) {
      if (error instanceof WorkflowCancelledError || isAbortError(error)) {
        await workflowRuns.cancelRun(bookId, run.id, error instanceof Error ? error.message : '用户终止工作流');
        throw error;
      }

      const stepIndex = run.steps.findIndex((step) => step.status === 'running');
      const targetStepIndex = stepIndex === -1 ? Math.min(run.stepIndex, Math.max(run.steps.length - 1, 0)) : stepIndex;
      const message = error instanceof Error ? error.message : '报告工作流执行失败';
      run.status = 'failed';
      run.finishedAt = new Date().toISOString();
      run.error = { step: run.steps[targetStepIndex]?.label ?? '未知步骤', message };
      this.markRunStep(run, targetStepIndex, 'failed', message);
      await this.saveRun(bookId, run);
      throw error;
    } finally {
      workflowRuns.release(run.id);
    }
  }

  private async acceptSummarySuggestion(bookId: string, value: string) {
    await this.books.updateMarkdownCard(bookId, 'summary', value);
    return value;
  }

  private async acceptStoryStatusSuggestion(bookId: string, value: string) {
    await this.books.updateMarkdownCard(bookId, 'status', value);
    return value;
  }

  private async acceptWorldRuleSuggestion(bookId: string, suggestion: PostwriteSuggestion, value: string) {
    const target = /rules\.md$/i.test(suggestion.targetRef) ? 'rules' : 'world';
    await this.books.updateMarkdownCard(bookId, target, value);
    return value;
  }

  private async acceptPlotThreadSuggestion(bookId: string, value: string) {
    const parsed = JSON.parse(value) as Array<Partial<PlotThread>>;
    if (!Array.isArray(parsed)) {
      throw new Error('伏笔池建议必须是 JSON 数组。');
    }
    const currentThreads = await this.books.getPlotThreads(bookId);
    const nextThreads = this.mergePlotThreads(currentThreads, parsed);
    await this.books.savePlotThreads(bookId, nextThreads);
    return JSON.stringify(nextThreads, null, 2);
  }

  private async acceptCharacterSuggestion(bookId: string, value: string) {
    const parsed = JSON.parse(value) as Array<Partial<CharacterCard>>;
    if (!Array.isArray(parsed)) {
      throw new Error('角色状态建议必须是 JSON 数组。');
    }
    const currentCharacters = await this.books.getCharacters(bookId);
    const byId = new Map(currentCharacters.map((item) => [item.id, item]));
    const byName = new Map(currentCharacters.map((item) => [item.name.trim().toLowerCase(), item]));
    const nextCharacters = currentCharacters.map((item) => ({ ...item }));

    for (const raw of parsed) {
      const normalizedName = raw.name?.trim();
      const current = (raw.id ? byId.get(raw.id) : undefined) ?? (normalizedName ? byName.get(normalizedName.toLowerCase()) : undefined);
      const next: CharacterCard = {
        id: current?.id ?? raw.id?.trim() ?? `character-${nanoid(6)}`,
        name: normalizedName || current?.name || '未命名角色',
        roleType: raw.roleType === 'supporting' || raw.roleType === 'main' ? raw.roleType : current?.roleType ?? 'main',
        summary: raw.summary?.trim() || current?.summary || '',
        personality: raw.personality?.trim() || current?.personality || '',
        goal: raw.goal?.trim() || current?.goal || '',
        relationships: raw.relationships?.trim() || current?.relationships || '',
        currentState: raw.currentState?.trim() || current?.currentState || '',
        notes: raw.notes?.trim() || current?.notes || '',
        updatedAt: new Date().toISOString()
      };

      const existingIndex = nextCharacters.findIndex((item) => item.id === next.id);
      if (existingIndex === -1) {
        nextCharacters.push(next);
      } else {
        nextCharacters[existingIndex] = next;
      }
      byId.set(next.id, next);
      byName.set(next.name.trim().toLowerCase(), next);
    }

    await this.books.saveCharacters(bookId, nextCharacters);
    return JSON.stringify(nextCharacters, null, 2);
  }

  private async acceptSuggestion(bookId: string, suggestion: PostwriteSuggestion, value: string) {
    switch (suggestion.type) {
      case 'summary_update':
        return this.acceptSummarySuggestion(bookId, value);
      case 'story_status':
      case 'timeline_note':
        return this.acceptStoryStatusSuggestion(bookId, value);
      case 'world_rule_update':
        return this.acceptWorldRuleSuggestion(bookId, suggestion, value);
      case 'plot_thread_update':
        return this.acceptPlotThreadSuggestion(bookId, value);
      case 'character_state':
        return this.acceptCharacterSuggestion(bookId, value);
      default:
        throw new Error('暂不支持的写后建议类型。');
    }
  }

  auditChapter(bookId: string, chapterId?: string): Promise<ReportRecord> {
    return this.executeAiReport('audit', bookId, chapterId);
  }

  continuityCheck(bookId: string, chapterId?: string): Promise<ReportRecord> {
    return this.executeAiReport('continuity-check', bookId, chapterId);
  }

  hypeCheck(bookId: string, chapterId?: string): Promise<ReportRecord> {
    return this.executeAiReport('hype-check', bookId, chapterId);
  }

  private resolvePostwriteTemplate(templates: PromptTemplate[]) {
    return templates.find((item) => item.taskType === 'postwrite_update') ?? null;
  }

  private pickPostwriteGoal(ctx: ReportContext) {
    const currentNumber = ctx.current?.number;
    const candidates = [...ctx.chapterGoals].sort((left, right) => left.updatedAt.localeCompare(right.updatedAt));
    if (currentNumber !== undefined) {
      const exact = [...candidates].reverse().find((item) => item.chapterId === ctx.current?.id || item.chapterNumber === currentNumber);
      if (exact) {
        return exact;
      }
    }
    return [...candidates].reverse().find((item) => item.status === 'confirmed' || item.status === 'used') ?? [...candidates].reverse()[0];
  }

  private mergePlotThreads(
    existingThreads: PlotThread[],
    incomingThreads: Array<Partial<PlotThread>>,
    chapterId?: string
  ): PlotThread[] {
    const byId = new Map(existingThreads.map((item) => [item.id, item]));
    const byTitle = new Map(existingThreads.map((item) => [item.title.trim().toLowerCase(), item]));

    for (const raw of incomingThreads) {
      const normalizedTitle = raw.title?.trim();
      const current =
        (raw.id ? byId.get(raw.id) : undefined) ??
        (normalizedTitle ? byTitle.get(normalizedTitle.toLowerCase()) : undefined);

      const next: PlotThread = {
        id: current?.id ?? raw.id?.trim() ?? `thread-${nanoid(6)}`,
        title: normalizedTitle || current?.title || '未命名伏笔',
        description: raw.description?.trim() || current?.description || '',
        status:
          raw.status === 'resolved' || raw.status === 'progressing' || raw.status === 'seeded' || raw.status === 'planned'
            ? raw.status
            : current?.status ?? 'seeded',
        relatedChapterIds: Array.from(
          new Set([
            ...(current?.relatedChapterIds ?? []),
            ...(Array.isArray(raw.relatedChapterIds) ? raw.relatedChapterIds.filter(Boolean) : []),
            ...(chapterId ? [chapterId] : [])
          ])
        ),
        notes: raw.notes?.trim() || current?.notes || '',
        updatedAt: new Date().toISOString()
      };

      byId.set(next.id, next);
      byTitle.set(next.title.trim().toLowerCase(), next);
    }

    return Array.from(byId.values()).sort((left, right) => left.updatedAt.localeCompare(right.updatedAt));
  }

  private createStatusCardUpdate(ctx: ReportContext) {
    const currentTitle = ctx.current?.title ?? '当前章节';
    const currentGoal = this.pickPostwriteGoal(ctx);
    const unresolvedThreads = ctx.plotThreads.filter((item) => item.status !== 'resolved').slice(0, 8);
    const nextChapterNumber = (ctx.current?.number ?? ctx.chapters.length) + 1;
    const nextBeat = currentGoal?.endingHook || currentGoal?.plotGoal || '延续当前主冲突并推进尚未回收的伏笔';
    const ongoingEvent = currentGoal?.plotGoal || currentGoal?.conflictGoal || currentGoal?.endingHook || short(ctx.currentContent, 120) || '当前主事件待补充';
    const threadLines = unresolvedThreads.length
      ? unresolvedThreads.map((item) => `- ${item.title}（${item.status}）`).join('\n')
      : '- 暂无已登记伏笔，下一章需从本章新埋线索中继续推进';

    const sections = [
      `# 故事当前状态`,
      '',
      `## 最新章节`,
      `- 当前推进到：${currentTitle}`,
      `- 本章最新进展：${short(ctx.currentContent, 220) || '待补充'}`,
      '',
      `## 正在进行的核心事件`,
      `- 当前长线事件：${ongoingEvent}`,
      `- 处理策略：允许同一事件跨多个章节连续展开，本章只推进到最有张力的一段，不强行一次结清。`,
      '',
      `## 角色与局势`,
      ctx.characters.length
        ? ctx.characters.slice(0, 8).map((item) => `- ${item.name}：${item.currentState || item.goal || item.summary || '状态待补充'}`).join('\n')
        : '- 暂无角色状态记录',
      '',
      `## 未解决伏笔`,
      threadLines,
      '',
      `## 下一章必须承接`,
      `- 优先续写上一章尚未收束的事件与冲突，不要另起一条无关的新故事线。`,
      `- 若当前核心事件尚未结束，下一章继续写同一事件的升级、转折、爆发或余波。`,
      `- 下一章预期重点：${nextBeat}`,
      `- 下一章章节序号：第 ${nextChapterNumber} 章`
    ];

    return sections.join('\n').trim();
  }

  private createGuaranteedPlotThreadSuggestion(ctx: ReportContext): PostwriteSuggestion {
    const currentTitle = ctx.current?.title ?? '当前章节';
    const currentGoal = this.pickPostwriteGoal(ctx);
    const mustAdvance = new Set([...(currentGoal?.mustAdvanceThreads ?? []), ...(currentGoal?.mustResolveThreads ?? [])].filter(Boolean));
    const seededThreadTitle = currentGoal?.endingHook?.trim() || `${currentTitle} 后续悬念`;
    const incomingThreads: Array<Partial<PlotThread>> = [
      ...ctx.plotThreads
        .filter((item) => mustAdvance.size === 0 || mustAdvance.has(item.id) || mustAdvance.has(item.title))
        .map((item): Partial<PlotThread> => ({
          id: item.id,
          title: item.title,
          description: item.description,
          status: currentGoal?.mustResolveThreads.includes(item.id) || currentGoal?.mustResolveThreads.includes(item.title) ? 'resolved' : 'progressing',
          relatedChapterIds: [...item.relatedChapterIds, ...(ctx.current ? [ctx.current.id] : [])],
          notes: [item.notes, `本章《${currentTitle}》已推进该伏笔，下一章继续承接。`].filter(Boolean).join('\n')
        })),
      {
        title: seededThreadTitle,
        description: currentGoal?.plotGoal || `由《${currentTitle}》引出的后续主线悬念，需要在后续章节继续推进或回收。`,
        status: 'seeded',
        relatedChapterIds: ctx.current ? [ctx.current.id] : [],
        notes: [
          currentGoal?.endingHook ? `本章结尾期待点：${currentGoal.endingHook}` : '',
          currentGoal?.notes ? `目标卡备注：${currentGoal.notes}` : ''
        ].filter(Boolean).join('\n')
      }
    ];
    const existingThreads = this.mergePlotThreads(ctx.plotThreads, incomingThreads, ctx.current?.id);

    return {
      id: `suggestion-${nanoid(6)}`,
      type: 'plot_thread_update',
      targetRef: 'cards/plot_threads.json',
      currentValue: JSON.stringify(ctx.plotThreads, null, 2),
      suggestedValue: JSON.stringify(existingThreads, null, 2),
      reason: '本章完成后需要把已推进的伏笔状态同步到伏笔池，并补登记下一章要继续承接的新悬念。'
    };
  }

  private createGuaranteedCharacterSuggestion(ctx: ReportContext): PostwriteSuggestion | null {
    if (!ctx.characters.length) {
      return null;
    }

    const currentTitle = ctx.current?.title ?? '当前章节';
    const currentGoal = this.pickPostwriteGoal(ctx);
    const characterNames = new Set(currentGoal?.appearingCharacters.map((item) => item.trim()).filter(Boolean) ?? []);
    const nextCharacters = ctx.characters.map((item) => {
      const shouldHighlight = characterNames.size === 0 || characterNames.has(item.name) || characterNames.has(item.id);
      if (!shouldHighlight) {
        return item;
      }
      return {
        ...item,
        currentState: [item.currentState, `已推进至《${currentTitle}》阶段，需承接本章余波与下一步行动。`].filter(Boolean).join('；'),
        notes: [item.notes, currentGoal?.emotionGoal ? `本章情绪推进：${currentGoal.emotionGoal}` : ''].filter(Boolean).join('\n'),
        updatedAt: new Date().toISOString()
      };
    });

    return {
      id: `suggestion-${nanoid(6)}`,
      type: 'character_state',
      targetRef: 'cards/characters.json',
      currentValue: JSON.stringify(ctx.characters, null, 2),
      suggestedValue: JSON.stringify(nextCharacters, null, 2),
      reason: '本章结束后需要同步角色当前处境，保证下一章继续沿用同一批角色状态。'
    };
  }

  private buildPostwritePrompt(template: PromptTemplate, ctx: ReportContext) {
    return template.userPrompt
      .replace('{{currentChapter}}', ctx.currentContent)
      .replace('{{previousChapter}}', ctx.previousContent)
      .replace('{{recentChapters}}', toJsonBlock(ctx.recentChapters))
      .replace('{{characters}}', toJsonBlock(ctx.characters))
      .replace('{{statusCard}}', ctx.markdownCards.status)
      .replace('{{plotThreads}}', toJsonBlock(ctx.plotThreads))
      .replace('{{world}}', ctx.markdownCards.world)
      .replace('{{rules}}', ctx.markdownCards.rules)
      .replace('{{outline}}', ctx.markdownCards.outline)
      .replace('{{summary}}', ctx.markdownCards.summary);
  }

  private createFallbackPostwriteSuggestions(ctx: ReportContext): PostwriteSuggestion[] {
    const currentChapterTitle = ctx.current?.title ?? '当前章节';
    const unresolvedThreads = ctx.plotThreads.filter((item) => item.status !== 'resolved');
    const suggestions: PostwriteSuggestion[] = [
      {
        id: `suggestion-${nanoid(6)}`,
        type: 'summary_update',
        targetRef: 'cards/summary.md',
        currentValue: ctx.markdownCards.summary,
        suggestedValue: `${ctx.markdownCards.summary}\n\n- ${currentChapterTitle}: ${short(ctx.currentContent, 100)}`.trim(),
        reason: '章节已新增，需要把最新进展写入 Summary。'
      },
      this.createGuaranteedPlotThreadSuggestion(ctx),
      {
        id: `suggestion-${nanoid(6)}`,
        type: 'story_status',
        targetRef: 'cards/status.md',
        currentValue: ctx.markdownCards.status,
        suggestedValue: this.createStatusCardUpdate(ctx),
        reason: unresolvedThreads.length
          ? `本章完成后应把 ${unresolvedThreads.length} 条未解决伏笔和当前局势同步到状态卡。`
          : '本章完成后应补齐当前局势和下一章承接点。'
      }
    ];

    const characterSuggestion = this.createGuaranteedCharacterSuggestion(ctx);
    if (characterSuggestion) {
      suggestions.push(characterSuggestion);
    }

    return suggestions;
  }

  private normalizePostwriteSuggestions(ctx: ReportContext, raw: string): PostwriteSuggestion[] {
    const parsed = JSON.parse(raw) as Array<Partial<PostwriteSuggestion>>;
    if (!Array.isArray(parsed)) {
      throw new Error('写后建议输出必须是数组。');
    }

    const normalized: PostwriteSuggestion[] = parsed.flatMap((item) => {
      const type = item.type;
      const suggestedValue = typeof item.suggestedValue === 'string' ? item.suggestedValue.trim() : '';
      if (!type || !suggestedValue) {
        return [];
      }

      const targetRef =
        typeof item.targetRef === 'string' && item.targetRef.trim()
          ? item.targetRef.trim()
          : type === 'summary_update'
            ? 'cards/summary.md'
            : type === 'plot_thread_update'
              ? 'cards/plot_threads.json'
              : type === 'character_state'
                ? 'cards/characters.json'
                : type === 'world_rule_update'
                  ? 'cards/world.md'
                  : 'cards/status.md';

      const currentValue =
        type === 'summary_update'
          ? ctx.markdownCards.summary
          : type === 'plot_thread_update'
            ? JSON.stringify(ctx.plotThreads, null, 2)
            : type === 'character_state'
              ? JSON.stringify(ctx.characters, null, 2)
              : type === 'world_rule_update'
                ? /rules\.md$/i.test(targetRef)
                  ? ctx.markdownCards.rules
                  : ctx.markdownCards.world
                : ctx.markdownCards.status;

      return [{
        id: item.id?.trim() || `suggestion-${nanoid(6)}`,
        type,
        targetRef,
        currentValue,
        suggestedValue,
        reason: typeof item.reason === 'string' && item.reason.trim() ? item.reason.trim() : '本章写作后需要同步更新资料。'
      } satisfies PostwriteSuggestion];
    });

    const byType = new Map(normalized.map((item) => [item.type, item]));
    if (!byType.has('plot_thread_update')) {
      const guaranteedPlotThread = this.createGuaranteedPlotThreadSuggestion(ctx);
      normalized.push(guaranteedPlotThread);
      byType.set('plot_thread_update', guaranteedPlotThread);
    }
    if (!byType.has('story_status')) {
      const guaranteedStatus: PostwriteSuggestion = {
        id: `suggestion-${nanoid(6)}`,
        type: 'story_status',
        targetRef: 'cards/status.md',
        currentValue: ctx.markdownCards.status,
        suggestedValue: this.createStatusCardUpdate(ctx),
        reason: '需要把当前局势、未回收伏笔和下一章承接点同步到状态卡。'
      };
      normalized.push(guaranteedStatus);
      byType.set('story_status', guaranteedStatus);
    }
    if (!byType.has('character_state')) {
      const guaranteedCharacter = this.createGuaranteedCharacterSuggestion(ctx);
      if (guaranteedCharacter) {
        normalized.push(guaranteedCharacter);
      }
    }

    return normalized;
  }

  async postwriteSuggestions(bookId: string, chapterId?: string): Promise<PostwriteSuggestion[]> {
    const ctx = await this.buildContext(bookId, chapterId);
    const [templates, resolvedModel] = await Promise.all([
      this.books.getTemplates(bookId),
      this.models.getResolvedDefaultModel()
    ]);
    const template = this.resolvePostwriteTemplate(templates);
    const fallback = this.createFallbackPostwriteSuggestions(ctx);

    if (!template || !resolvedModel?.provider || !resolvedModel.modelId) {
      return fallback;
    }

    try {
      const prompt = this.buildPostwritePrompt(template, ctx);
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
          temperature: 0.2
        })
      });

      if (!response.ok) {
        return fallback;
      }

      const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
      const content = data.choices?.[0]?.message?.content?.trim();
      if (!content) {
        return fallback;
      }

      const normalized = this.normalizePostwriteSuggestions(ctx, content);
      return normalized.length ? normalized : fallback;
    } catch {
      return fallback;
    }
  }

  async runAutomaticPostwrite(
    bookId: string,
    chapterId: string,
    _sourceWorkflowType: 'generate' | 'rewrite' | 'polish'
  ): Promise<PostwriteBatchResult> {
    try {
      const suggestions = await this.postwriteSuggestions(bookId, chapterId);
      const autoApplyTypes = new Set<PostwriteSuggestion['type']>(['summary_update', 'plot_thread_update', 'character_state', 'story_status', 'timeline_note']);
      const appliedResults: PostwriteSuggestionActionResult[] = [];
      const pendingSuggestions: PostwriteSuggestion[] = [];
      const errors: string[] = [];

      for (const suggestion of suggestions) {
        if (!autoApplyTypes.has(suggestion.type)) {
          pendingSuggestions.push(suggestion);
          continue;
        }

        try {
          appliedResults.push(await this.applyPostwriteSuggestion(bookId, { chapterId, suggestion }));
        } catch (error) {
          pendingSuggestions.push(suggestion);
          errors.push(`${suggestion.type}: ${error instanceof Error ? error.message : '写回失败'}`);
        }
      }

      return {
        suggestions,
        pendingSuggestions,
        appliedResults,
        error: errors.length ? errors.join('；') : undefined
      };
    } catch (error) {
      return {
        suggestions: [],
        pendingSuggestions: [],
        appliedResults: [],
        error: error instanceof Error ? error.message : '写后资料自动更新失败'
      };
    }
  }

  async applyPostwriteSuggestion(bookId: string, input: PostwriteSuggestionApplyInput): Promise<PostwriteSuggestionActionResult> {
    const run = this.createPostwriteRun(bookId, input.chapterId, `接受写后建议 ${input.suggestion.id}`);
    await this.saveRun(bookId, run);

    const value = (input.editedValue ?? input.suggestion.suggestedValue).trim();
    if (!value) {
      throw new Error('写回内容不能为空。');
    }

    this.markRunStep(run, 1, 'running');
    await this.saveRun(bookId, run);

    try {
      const appliedValue = await this.acceptSuggestion(bookId, input.suggestion, value);
      this.markRunStep(run, 1, 'completed', input.editedValue ? '按编辑后的内容写回' : '按建议内容写回');
      this.markRunStep(run, 2, 'completed', `${input.suggestion.type} -> ${input.suggestion.targetRef}`);
      run.status = 'completed';
      run.finishedAt = new Date().toISOString();
      run.resultRefs = [input.suggestion.targetRef];
      await this.saveRun(bookId, run);

      return {
        run,
        suggestionId: input.suggestion.id,
        action: 'accepted',
        targetRef: input.suggestion.targetRef,
        appliedValue
      };
    } catch (error) {
      run.status = 'failed';
      run.finishedAt = new Date().toISOString();
      run.error = {
        step: run.steps[1].label,
        message: error instanceof Error ? error.message : '写后建议写回失败'
      };
      this.markRunStep(run, 1, 'failed', run.error.message);
      await this.saveRun(bookId, run);
      throw error;
    }
  }

  async rejectPostwriteSuggestion(bookId: string, input: PostwriteSuggestionRejectInput): Promise<PostwriteSuggestionActionResult> {
    const run = this.createPostwriteRun(bookId, input.chapterId, `拒绝写后建议 ${input.suggestion.id}`);
    await this.saveRun(bookId, run);
    this.markRunStep(run, 1, 'skipped', '用户拒绝写回本地资料');
    this.markRunStep(run, 2, 'completed', input.reason?.trim() || `${input.suggestion.type} 已拒绝`);
    run.status = 'completed';
    run.finishedAt = new Date().toISOString();
    run.resultRefs = [input.suggestion.targetRef];
    await this.saveRun(bookId, run);

    return {
      run,
      suggestionId: input.suggestion.id,
      action: 'rejected',
      targetRef: input.suggestion.targetRef,
      reason: input.reason?.trim() || '用户拒绝该建议'
    };
  }
}
