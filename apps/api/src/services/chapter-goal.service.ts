import { nanoid } from 'nanoid';
import type { ChapterGoalCard, PromptTemplate } from '../domain/types.js';
import { BookRepository } from '../storage/book.repository.js';
import { ModelService } from './model.service.js';

const now = () => new Date().toISOString();
const toJsonBlock = (value: unknown) => JSON.stringify(value, null, 2);

export class ChapterGoalService {
  constructor(
    private readonly books: BookRepository,
    private readonly models: ModelService
  ) {}

  private async loadTemplate(bookId: string): Promise<PromptTemplate | null> {
    const templates = await this.books.getTemplates(bookId);
    return templates.find((item) => item.taskType === 'chapter_goal_suggest') ?? null;
  }

  private normalizeGoalCard(raw: Partial<ChapterGoalCard>, chapterNumber: number, targetWords: number): ChapterGoalCard {
    const createdAt = now();
    const updatedAt = createdAt;
    return {
      id: raw.id?.trim() || `goal-${nanoid(8)}`,
      chapterId: raw.chapterId,
      chapterNumber: raw.chapterNumber ?? chapterNumber,
      title: raw.title?.trim() || `第 ${chapterNumber} 章目标卡`,
      plotGoal: raw.plotGoal?.trim() || '',
      emotionGoal: raw.emotionGoal?.trim() || '',
      conflictGoal: raw.conflictGoal?.trim() || '',
      appearingCharacters: Array.isArray(raw.appearingCharacters) ? raw.appearingCharacters.filter(Boolean) : [],
      mustAdvanceThreads: Array.isArray(raw.mustAdvanceThreads) ? raw.mustAdvanceThreads.filter(Boolean) : [],
      mustResolveThreads: Array.isArray(raw.mustResolveThreads) ? raw.mustResolveThreads.filter(Boolean) : [],
      requiredInfo: Array.isArray(raw.requiredInfo) ? raw.requiredInfo.filter(Boolean) : [],
      forbiddenContent: Array.isArray(raw.forbiddenContent) ? raw.forbiddenContent.filter(Boolean) : [],
      endingHook: raw.endingHook?.trim() || '',
      targetWords: raw.targetWords && raw.targetWords > 0 ? raw.targetWords : targetWords,
      notes: raw.notes?.trim() || '',
      status: raw.status === 'used' ? 'used' : raw.status === 'confirmed' ? 'confirmed' : 'draft',
      createdAt,
      updatedAt
    };
  }

  async suggestGoal(bookId: string): Promise<ChapterGoalCard> {
    const [template, resolvedModel, meta, chapters, plotThreads, markdownCards] = await Promise.all([
      this.loadTemplate(bookId),
      this.models.getResolvedDefaultModel(),
      this.books.getBookMeta(bookId),
      this.books.getChapterIndex(bookId),
      this.books.getPlotThreads(bookId),
      this.books.getMarkdownCards(bookId)
    ]);

    if (!template || !resolvedModel?.provider || !resolvedModel.modelId) {
      throw new Error('未找到可用的章节目标卡建议模板或默认模型');
    }

    const currentEntry = chapters.find((item) => item.id === meta.currentChapterId) ?? chapters.at(-1);
    const previousChapter = currentEntry ? await this.books.getChapterContent(bookId, currentEntry.fileName) : '';
    const nextChapterNumber = (currentEntry?.number ?? chapters.length) + 1;

    const prompt = template.userPrompt
      .replace('{{previousChapter}}', previousChapter)
      .replace('{{plotThreads}}', toJsonBlock(plotThreads))
      .replace('{{outline}}', markdownCards.outline)
      .replace('{{summary}}', markdownCards.summary);

    const response = await fetch(`${resolvedModel.provider.apiBase.replace(/\/+$/g, '')}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${resolvedModel.provider.apiKey}`
      },
      body: JSON.stringify({
        model: resolvedModel.modelId,
        messages: [
          {
            role: 'system',
            content: `${template.systemPrompt}\n你必须只输出 JSON 对象，字段包括 title、plotGoal、emotionGoal、conflictGoal、appearingCharacters、mustAdvanceThreads、mustResolveThreads、requiredInfo、forbiddenContent、endingHook、targetWords、notes。`
          },
          { role: 'user', content: prompt }
        ],
        temperature: 0.4
      })
    });

    if (!response.ok) {
      throw new Error(`章节目标卡建议生成失败：${response.status}`);
    }

    const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) {
      throw new Error('模型没有返回章节目标卡建议');
    }

    let parsed: Partial<ChapterGoalCard>;
    try {
      parsed = JSON.parse(content) as Partial<ChapterGoalCard>;
    } catch {
      throw new Error('章节目标卡建议返回格式不是有效 JSON');
    }

    const goal = this.normalizeGoalCard(parsed, nextChapterNumber, meta.targetWordsPerChapter);
    const existingGoals = await this.books.getChapterGoals(bookId);
    await this.books.saveChapterGoals(bookId, [...existingGoals, goal]);
    return goal;
  }
}
