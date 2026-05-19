import path from 'node:path';
import fs from 'fs-extra';
import matter from 'gray-matter';
import { nanoid } from 'nanoid';
import type {
  BookMeta,
  ChapterDetail,
  ChapterGoalCard,
  ChapterIndexEntry,
  ChapterVersionDetail,
  ChapterVersionMeta,
  CharacterCard,
  CreateBookInput,
  DeleteChapterResponse,
  MarkdownCards,
  PlotThread,
  PromptTemplate,
  RestoreChapterVersionResponse,
  WorkflowRun
} from '../domain/types.js';
import {
  ensureJsonFile,
  ensureTextFile,
  paths,
  readJson,
  readText,
  writeJson
} from './file-store.js';
import { createDefaultTemplates } from '../utils/default-templates.js';

const emptyMarkdown = '';

const createBookId = (title: string) => {
  const base = title
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `${base || 'book'}-${nanoid(6)}`;
};

const countWords = (value: string) => value.replace(/\s+/g, '').length;

const sortVersionsDesc = <T extends { createdAt: string }>(versions: T[]) => versions.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

export class BookRepository {
  private bookDir(bookId: string) {
    return path.join(paths.booksDir, bookId);
  }

  private metaPath(bookId: string) {
    return path.join(this.bookDir(bookId), 'meta.json');
  }

  private chapterIndexPath(bookId: string) {
    return path.join(this.bookDir(bookId), 'chapters', 'index.json');
  }

  private async touchBook(bookId: string, updater: (meta: BookMeta) => BookMeta): Promise<BookMeta> {
    const current = await this.getBookMeta(bookId);
    const next = updater(current);
    await writeJson(this.metaPath(bookId), next);
    return next;
  }

  private async recalculateMetaTotals(bookId: string, currentChapterId?: string | null): Promise<BookMeta> {
    const chapters = await this.getChapterIndex(bookId);
    const totalWords = chapters.reduce((sum, chapter) => sum + chapter.wordCount, 0);
    return this.touchBook(bookId, (meta) => ({
      ...meta,
      totalChapters: chapters.length,
      totalWords,
      currentChapterId: currentChapterId === undefined ? meta.currentChapterId : currentChapterId ?? undefined,
      updatedAt: new Date().toISOString()
    }));
  }

  async createBook(input: CreateBookInput): Promise<BookMeta> {
    const id = createBookId(input.title);
    const now = new Date().toISOString();
    const meta: BookMeta = {
      id,
      title: input.title,
      genre: input.genre,
      plannedChapters: input.plannedChapters,
      targetWordsPerChapter: input.targetWordsPerChapter,
      description: input.description,
      createdAt: now,
      updatedAt: now,
      totalChapters: 0,
      totalWords: 0,
      theme: 'system'
    };

    const root = this.bookDir(id);
    await fs.ensureDir(root);
    await ensureJsonFile(this.metaPath(id), meta);
    await ensureJsonFile(this.chapterIndexPath(id), [] as ChapterIndexEntry[]);
    await ensureJsonFile(path.join(root, 'cards', 'characters.json'), [] as CharacterCard[]);
    await ensureJsonFile(path.join(root, 'cards', 'plot_threads.json'), [] as PlotThread[]);
    await ensureJsonFile(path.join(root, 'cards', 'chapter_goals.json'), [] as ChapterGoalCard[]);
    await ensureTextFile(path.join(root, 'cards', 'status.md'), emptyMarkdown);
    await ensureTextFile(path.join(root, 'cards', 'world.md'), emptyMarkdown);
    await ensureTextFile(path.join(root, 'cards', 'rules.md'), emptyMarkdown);
    await ensureTextFile(path.join(root, 'cards', 'outline.md'), emptyMarkdown);
    await ensureTextFile(path.join(root, 'cards', 'summary.md'), input.description);
    await ensureJsonFile(path.join(root, 'chat', 'messages.json'), []);
    await ensureJsonFile(path.join(root, 'workflow', 'runs.json'), [] as WorkflowRun[]);
    await fs.ensureDir(path.join(root, 'workflow', 'context_snapshots'));
    await fs.ensureDir(path.join(root, 'audit', 'continuity-checks'));
    await fs.ensureDir(path.join(root, 'audit', 'hype-checks'));
    await fs.ensureDir(path.join(root, 'chapters', 'versions'));
    await fs.ensureDir(path.join(root, 'export'));
    await ensureJsonFile(path.join(root, 'prompts', 'templates.json'), createDefaultTemplates() as PromptTemplate[]);

    return meta;
  }

  async listBooks(): Promise<BookMeta[]> {
    const exists = await fs.pathExists(paths.booksDir);
    if (!exists) {
      return [];
    }

    const entries = await fs.readdir(paths.booksDir);
    const books: BookMeta[] = [];

    for (const entry of entries) {
      const metaFile = path.join(paths.booksDir, entry, 'meta.json');
      if (await fs.pathExists(metaFile)) {
        books.push(await readJson<BookMeta>(metaFile));
      }
    }

    return books.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getBookMeta(bookId: string): Promise<BookMeta> {
    return readJson<BookMeta>(this.metaPath(bookId));
  }

  async getChapterIndex(bookId: string): Promise<ChapterIndexEntry[]> {
    return readJson<ChapterIndexEntry[]>(this.chapterIndexPath(bookId));
  }

  async readMarkdownCard(bookId: string, name: 'status' | 'world' | 'rules' | 'outline' | 'summary'): Promise<string> {
    return readText(path.join(this.bookDir(bookId), 'cards', `${name}.md`));
  }

  async getCharacters(bookId: string): Promise<CharacterCard[]> {
    return readJson<CharacterCard[]>(path.join(this.bookDir(bookId), 'cards', 'characters.json'));
  }

  async getPlotThreads(bookId: string): Promise<PlotThread[]> {
    return readJson<PlotThread[]>(path.join(this.bookDir(bookId), 'cards', 'plot_threads.json'));
  }

  async getChapterGoals(bookId: string): Promise<ChapterGoalCard[]> {
    return readJson<ChapterGoalCard[]>(path.join(this.bookDir(bookId), 'cards', 'chapter_goals.json'));
  }

  async getWorkflowRuns(bookId: string): Promise<WorkflowRun[]> {
    return readJson<WorkflowRun[]>(path.join(this.bookDir(bookId), 'workflow', 'runs.json'));
  }

  async getTemplates(bookId: string): Promise<PromptTemplate[]> {
    return readJson<PromptTemplate[]>(path.join(this.bookDir(bookId), 'prompts', 'templates.json'));
  }

  async getChapterContent(bookId: string, fileName: string): Promise<string> {
    return readText(path.join(this.bookDir(bookId), 'chapters', fileName));
  }

  async getMarkdownCards(bookId: string): Promise<MarkdownCards> {
    const [status, world, rules, outline, summary] = await Promise.all([
      this.readMarkdownCard(bookId, 'status'),
      this.readMarkdownCard(bookId, 'world'),
      this.readMarkdownCard(bookId, 'rules'),
      this.readMarkdownCard(bookId, 'outline'),
      this.readMarkdownCard(bookId, 'summary')
    ]);

    return { status, world, rules, outline, summary };
  }

  async updateMarkdownCard(bookId: string, name: keyof MarkdownCards, content: string): Promise<void> {
    await fs.writeFile(path.join(this.bookDir(bookId), 'cards', `${name}.md`), content, 'utf8');
    await this.touchBook(bookId, (meta) => ({ ...meta, updatedAt: new Date().toISOString() }));
  }

  async saveCharacters(bookId: string, characters: CharacterCard[]): Promise<void> {
    await writeJson(path.join(this.bookDir(bookId), 'cards', 'characters.json'), characters);
    await this.touchBook(bookId, (meta) => ({ ...meta, updatedAt: new Date().toISOString() }));
  }

  async savePlotThreads(bookId: string, plotThreads: PlotThread[]): Promise<void> {
    await writeJson(path.join(this.bookDir(bookId), 'cards', 'plot_threads.json'), plotThreads);
    await this.touchBook(bookId, (meta) => ({ ...meta, updatedAt: new Date().toISOString() }));
  }

  async saveChapterGoals(bookId: string, chapterGoals: ChapterGoalCard[]): Promise<void> {
    await writeJson(path.join(this.bookDir(bookId), 'cards', 'chapter_goals.json'), chapterGoals);
    await this.touchBook(bookId, (meta) => ({ ...meta, updatedAt: new Date().toISOString() }));
  }

  async createChapter(bookId: string, title?: string): Promise<ChapterIndexEntry> {
    const chapters = await this.getChapterIndex(bookId);
    const nextNumber = chapters.length + 1;
    const chapterId = `chapter-${String(nextNumber).padStart(3, '0')}`;
    const fileName = `${chapterId}.md`;
    const now = new Date().toISOString();
    const chapter: ChapterIndexEntry = {
      id: chapterId,
      number: nextNumber,
      title: title?.trim() || `第 ${nextNumber} 章`,
      fileName,
      wordCount: 0,
      createdAt: now,
      updatedAt: now,
      status: 'draft'
    };

    await fs.writeFile(path.join(this.bookDir(bookId), 'chapters', fileName), '', 'utf8');
    await writeJson(this.chapterIndexPath(bookId), [...chapters, chapter]);
    await this.recalculateMetaTotals(bookId, chapterId);
    return chapter;
  }

  async getChapterById(bookId: string, chapterId: string): Promise<ChapterIndexEntry | undefined> {
    const chapters = await this.getChapterIndex(bookId);
    return chapters.find((item) => item.id === chapterId);
  }

  async saveChapterContent(bookId: string, chapterId: string, content: string, title?: string): Promise<ChapterIndexEntry> {
    const index = await this.getChapterIndex(bookId);
    const now = new Date().toISOString();
    const current = index.find((item) => item.id === chapterId);
    if (!current) {
      throw new Error('章节不存在');
    }

    const nextChapter: ChapterIndexEntry = {
      ...current,
      title: title?.trim() || current.title,
      wordCount: countWords(content),
      updatedAt: now
    };

    await fs.writeFile(path.join(this.bookDir(bookId), 'chapters', current.fileName), content, 'utf8');
    await writeJson(
      this.chapterIndexPath(bookId),
      index.map((item) => (item.id === chapterId ? nextChapter : item))
    );
    await this.recalculateMetaTotals(bookId, chapterId);
    return nextChapter;
  }

  async createChapterVersion(
    bookId: string,
    chapterId: string,
    content: string,
    input: {
      source: string;
      modelId?: string;
      templateId?: string;
      userCommand?: string;
      note?: string;
    }
  ): Promise<ChapterVersionMeta> {
    const chapter = await this.getChapterById(bookId, chapterId);
    if (!chapter) {
      throw new Error('章节不存在');
    }

    const versionId = `version-${Date.now()}-${nanoid(6)}`;
    const createdAt = new Date().toISOString();
    const fileName = `${versionId}.md`;
    const versionPath = path.join(this.bookDir(bookId), 'chapters', 'versions', chapterId, fileName);
    const payload = matter.stringify(content, {
      versionId,
      chapterId,
      createdAt,
      source: input.source,
      modelId: input.modelId,
      templateId: input.templateId,
      userCommand: input.userCommand,
      note: input.note
    });
    await fs.ensureDir(path.dirname(versionPath));
    await fs.writeFile(versionPath, payload, 'utf8');

    const nextChapter: ChapterIndexEntry = {
      ...chapter,
      latestVersionId: versionId,
      updatedAt: new Date().toISOString()
    };
    const index = await this.getChapterIndex(bookId);
    await writeJson(
      this.chapterIndexPath(bookId),
      index.map((item) => (item.id === chapterId ? nextChapter : item))
    );
    await this.recalculateMetaTotals(bookId, chapterId);

    return {
      versionId,
      chapterId,
      createdAt,
      source: input.source,
      modelId: input.modelId,
      templateId: input.templateId,
      userCommand: input.userCommand,
      note: input.note,
      fileName
    };
  }

  async listChapterVersions(bookId: string, chapterId: string): Promise<ChapterVersionMeta[]> {
    const versionsDir = path.join(this.bookDir(bookId), 'chapters', 'versions', chapterId);
    const exists = await fs.pathExists(versionsDir);
    if (!exists) {
      return [];
    }

    const files = (await fs.readdir(versionsDir)).filter((file) => file.endsWith('.md'));
    const versions = await Promise.all(
      files.map(async (fileName) => {
        const raw = await fs.readFile(path.join(versionsDir, fileName), 'utf8');
        const parsed = matter(raw);
        return {
          versionId: String(parsed.data.versionId ?? fileName.replace(/\.md$/, '')),
          chapterId: String(parsed.data.chapterId ?? chapterId),
          createdAt: String(parsed.data.createdAt ?? ''),
          source: String(parsed.data.source ?? 'unknown'),
          modelId: parsed.data.modelId ? String(parsed.data.modelId) : undefined,
          templateId: parsed.data.templateId ? String(parsed.data.templateId) : undefined,
          userCommand: parsed.data.userCommand ? String(parsed.data.userCommand) : undefined,
          note: parsed.data.note ? String(parsed.data.note) : undefined,
          fileName
        } satisfies ChapterVersionMeta;
      })
    );

    return sortVersionsDesc(versions);
  }

  async getChapterVersionDetail(bookId: string, chapterId: string, versionId: string): Promise<ChapterVersionDetail> {
    const versions = await this.listChapterVersions(bookId, chapterId);
    const meta = versions.find((item) => item.versionId === versionId);
    if (!meta) {
      throw new Error('版本不存在');
    }

    const raw = await fs.readFile(path.join(this.bookDir(bookId), 'chapters', 'versions', chapterId, meta.fileName), 'utf8');
    const parsed = matter(raw);
    return { meta, content: parsed.content };
  }

  async restoreChapterVersion(bookId: string, chapterId: string, versionId: string): Promise<RestoreChapterVersionResponse> {
    const chapter = await this.getChapterById(bookId, chapterId);
    if (!chapter) {
      throw new Error('章节不存在');
    }

    const currentContent = await this.getChapterContent(bookId, chapter.fileName);
    const restoredFrom = await this.getChapterVersionDetail(bookId, chapterId, versionId);
    const backupVersion = await this.createChapterVersion(bookId, chapterId, currentContent, {
      source: 'manual_backup_before_restore',
      note: `恢复 ${versionId} 前自动备份`,
      userCommand: '恢复历史版本'
    });

    const savedChapter = await this.saveChapterContent(bookId, chapterId, restoredFrom.content, chapter.title);
    const restoredVersion = await this.createChapterVersion(bookId, chapterId, restoredFrom.content, {
      source: 'manual_restore',
      note: `从 ${versionId} 恢复为当前版本`,
      userCommand: '恢复历史版本'
    });

    return {
      chapter: {
        chapter: {
          ...savedChapter,
          latestVersionId: restoredVersion.versionId
        },
        content: restoredFrom.content
      },
      restoredFrom: restoredFrom.meta,
      backupVersion
    };
  }

  async deleteChapter(bookId: string, chapterId: string): Promise<DeleteChapterResponse> {
    const chapters = await this.getChapterIndex(bookId);
    const target = chapters.find((item) => item.id === chapterId);
    if (!target) {
      throw new Error('章节不存在');
    }

    await fs.remove(path.join(this.bookDir(bookId), 'chapters', target.fileName));
    await fs.remove(path.join(this.bookDir(bookId), 'chapters', 'versions', chapterId));

    const remaining = chapters.filter((item) => item.id !== chapterId);
    const reindexed = remaining.map((item, index) => ({
      ...item,
      number: index + 1,
      title: item.title.replace(/^第\s*\d+\s*章\s*/, `第 ${index + 1} 章 `)
    }));
    await writeJson(this.chapterIndexPath(bookId), reindexed);

    const currentMeta = await this.getBookMeta(bookId);
    const nextSelectedChapterId =
      currentMeta.currentChapterId === chapterId
        ? reindexed.at(-1)?.id
        : currentMeta.currentChapterId;
    await this.recalculateMetaTotals(bookId, nextSelectedChapterId ?? null);

    return {
      deletedChapterId: chapterId,
      nextSelectedChapterId
    };
  }
}
