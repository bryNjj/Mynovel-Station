import path from 'node:path';
import fs from 'fs-extra';
import { nanoid } from 'nanoid';
import type {
  CharacterCard,
  ImportApplyInput,
  ImportApplyResult,
  ImportPreviewItem,
  ImportPreviewResponse,
  ImportTargetType,
  PlotThread
} from '../domain/types.js';
import { BookRepository } from '../storage/book.repository.js';

const markdownCardFileMap = {
  status: 'cards/status.md',
  world: 'cards/world.md',
  rules: 'cards/rules.md',
  outline: 'cards/outline.md',
  summary: 'cards/summary.md'
} satisfies Record<Exclude<ImportTargetType, 'characters' | 'plotThreads' | 'unknown'>, string>;

const short = (value: string, size = 160) => value.replace(/\s+/g, ' ').trim().slice(0, size);

export class ImportService {
  constructor(private readonly books: BookRepository) {}

  private detectType(fileName: string, content: string): { type: ImportTargetType; confidence: ImportPreviewItem['confidence'] } {
    const lowerName = fileName.toLowerCase();
    const lowerContent = content.toLowerCase();

    if (/character|角色/.test(lowerName) || /currentstate|personality|relationships/.test(lowerContent)) {
      return { type: 'characters', confidence: 'high' };
    }

    if (/plot|thread|伏笔/.test(lowerName) || /planned|seeded|progressing|resolved/.test(lowerContent)) {
      return { type: 'plotThreads', confidence: 'high' };
    }

    if (/status|状态/.test(lowerName)) {
      return { type: 'status', confidence: 'high' };
    }

    if (/world|世界观/.test(lowerName)) {
      return { type: 'world', confidence: 'high' };
    }

    if (/rule|规则/.test(lowerName)) {
      return { type: 'rules', confidence: 'high' };
    }

    if (/outline|卷纲|大纲/.test(lowerName)) {
      return { type: 'outline', confidence: 'high' };
    }

    if (/summary|梗概|摘要/.test(lowerName)) {
      return { type: 'summary', confidence: 'high' };
    }

    if (/角色|人物/.test(content)) {
      return { type: 'characters', confidence: 'medium' };
    }

    if (/伏笔|线索/.test(content)) {
      return { type: 'plotThreads', confidence: 'medium' };
    }

    if (/世界观|设定/.test(content)) {
      return { type: 'world', confidence: 'medium' };
    }

    if (/规则|限制|约束/.test(content)) {
      return { type: 'rules', confidence: 'medium' };
    }

    if (/卷纲|大纲|剧情/.test(content)) {
      return { type: 'outline', confidence: 'medium' };
    }

    if (/summary|总结|概述/.test(content)) {
      return { type: 'summary', confidence: 'medium' };
    }

    return { type: 'unknown', confidence: 'low' };
  }

  private async collectMarkdownFiles(sourcePath: string): Promise<string[]> {
    const stat = await fs.stat(sourcePath);
    if (stat.isFile()) {
      if (!sourcePath.toLowerCase().endsWith('.md')) {
        throw new Error('当前只支持导入 Markdown 文件。');
      }
      return [sourcePath];
    }

    const entries = await fs.readdir(sourcePath, { withFileTypes: true });
    const nested = await Promise.all(
      entries.map(async (entry) => {
        const entryPath = path.join(sourcePath, entry.name);
        if (entry.isDirectory()) {
          return this.collectMarkdownFiles(entryPath);
        }
        if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
          return [entryPath];
        }
        return [] as string[];
      })
    );

    return nested.flat();
  }

  async previewImport(sourcePath: string): Promise<ImportPreviewResponse> {
    const resolvedPath = path.resolve(sourcePath);
    const files = await this.collectMarkdownFiles(resolvedPath);
    const items = await Promise.all(
      files.map(async (filePath) => {
        const content = await fs.readFile(filePath, 'utf8');
        const detected = this.detectType(path.basename(filePath), content);
        return {
          id: `import-${nanoid(8)}`,
          sourcePath: filePath,
          fileName: path.basename(filePath),
          detectedType: detected.type,
          confidence: detected.confidence,
          preview: short(content),
          content
        } satisfies ImportPreviewItem;
      })
    );

    return {
      sourcePath: resolvedPath,
      items
    };
  }

  private buildCharacterCards(content: string): CharacterCard[] {
    const now = new Date().toISOString();
    return content
      .split(/\n##+\s+/)
      .map((block) => block.trim())
      .filter(Boolean)
      .map((block, index) => {
        const [titleLine, ...rest] = block.split('\n');
        const body = rest.join('\n').trim() || block;
        return {
          id: `character-${nanoid(6)}`,
          name: titleLine.replace(/^#+\s*/, '').trim() || `导入角色 ${index + 1}`,
          roleType: 'supporting',
          summary: short(body, 120),
          personality: '',
          goal: '',
          relationships: '',
          currentState: '',
          notes: body,
          updatedAt: now
        } satisfies CharacterCard;
      });
  }

  private buildPlotThreads(content: string): PlotThread[] {
    const now = new Date().toISOString();
    return content
      .split(/\n[-*]\s+/)
      .map((block) => block.trim())
      .filter(Boolean)
      .map((block, index) => ({
        id: `thread-${nanoid(6)}`,
        title: short(block, 40) || `导入伏笔 ${index + 1}`,
        description: block,
        status: 'planned',
        relatedChapterIds: [],
        notes: '',
        updatedAt: now
      } satisfies PlotThread));
  }

  async applyImport(bookId: string, input: ImportApplyInput): Promise<ImportApplyResult> {
    const imported: ImportApplyResult['imported'] = [];

    for (const item of input.items) {
      switch (item.targetType) {
        case 'characters': {
          const characters = this.buildCharacterCards(item.content);
          await this.books.saveCharacters(bookId, characters);
          imported.push({ id: item.id, sourcePath: input.sourcePath, targetType: item.targetType, targetRef: 'cards/characters.json' });
          break;
        }
        case 'plotThreads': {
          const plotThreads = this.buildPlotThreads(item.content);
          await this.books.savePlotThreads(bookId, plotThreads);
          imported.push({ id: item.id, sourcePath: input.sourcePath, targetType: item.targetType, targetRef: 'cards/plot_threads.json' });
          break;
        }
        case 'status':
        case 'world':
        case 'rules':
        case 'outline':
        case 'summary': {
          await this.books.updateMarkdownCard(bookId, item.targetType, item.content);
          imported.push({ id: item.id, sourcePath: input.sourcePath, targetType: item.targetType, targetRef: markdownCardFileMap[item.targetType] });
          break;
        }
      }
    }

    return { imported };
  }
}
