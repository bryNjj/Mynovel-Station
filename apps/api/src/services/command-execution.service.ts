import path from 'node:path';
import type {
  ChapterGoalCard,
  CharacterCard,
  CharacterSettingField,
  CommandExecuteInput,
  CommandExecuteResult,
  CommandParseResult,
  WorkflowRun
} from '../domain/types.js';
import { BookRepository } from '../storage/book.repository.js';
import { paths, writeText } from '../storage/file-store.js';
import { CommandParserService } from './command-parser.service.js';
import { ChapterGoalService } from './chapter-goal.service.js';
import { ContextBuilderService } from './context-builder.service.js';
import { ReportService } from './report.service.js';
import { WorkbenchService } from './workbench.service.js';

const characterFieldLabel: Record<CharacterSettingField, string> = {
  summary: '简介',
  personality: '性格',
  goal: '目标',
  relationships: '关系',
  currentState: '当前状态',
  notes: '备注'
};

export class CommandExecutionService {
  constructor(
    private readonly books: BookRepository,
    private readonly parser: CommandParserService,
    private readonly contextBuilder: ContextBuilderService,
    private readonly workbench: WorkbenchService,
    private readonly reports: ReportService,
    private readonly chapterGoals: ChapterGoalService
  ) {}

  private async resolveChapterId(bookId: string, chapterId?: string) {
    if (chapterId) {
      return chapterId;
    }

    const [meta, chapters] = await Promise.all([this.books.getBookMeta(bookId), this.books.getChapterIndex(bookId)]);
    return meta.currentChapterId ?? chapters.at(-1)?.id;
  }

  private async buildPreviewResult(
    bookId: string,
    parsed: CommandParseResult,
    workflowType: Extract<WorkflowRun['type'], 'generate' | 'rewrite' | 'polish' | 'audit' | 'continuity-check' | 'hype-check'>
  ): Promise<CommandExecuteResult> {
    const preview =
      workflowType === 'rewrite'
        ? await this.contextBuilder.buildRewritePreview(bookId)
        : workflowType === 'polish'
          ? await this.contextBuilder.buildPolishPreview(bookId)
          : workflowType === 'audit'
            ? await this.contextBuilder.buildAuditPreview(bookId)
            : workflowType === 'continuity-check'
              ? await this.contextBuilder.buildContinuityPreview(bookId)
              : workflowType === 'hype-check'
                ? await this.contextBuilder.buildHypePreview(bookId)
                : await this.contextBuilder.buildGeneratePreview(bookId);

    return {
      command: parsed.command,
      status: 'preview-required',
      intent: parsed.intent,
      message: parsed.message,
      parsed,
      workflowType,
      preview
    };
  }

  private async exportChapter(bookId: string, chapterId: string) {
    const chapter = await this.books.getChapterById(bookId, chapterId);
    if (!chapter) {
      throw new Error('章节不存在');
    }
    const content = await this.books.getChapterContent(bookId, chapter.fileName);
    const fileName = `${chapter.id}.md`;
    await writeText(path.join(paths.booksDir, bookId, 'export', fileName), content);
    return { fileName, content };
  }

  private async exportBook(bookId: string) {
    const [meta, chapters] = await Promise.all([this.books.getBookMeta(bookId), this.books.getChapterIndex(bookId)]);
    const parts = [`# ${meta.title}`, '', meta.description, ''];
    for (const chapter of chapters) {
      const content = await this.books.getChapterContent(bookId, chapter.fileName);
      parts.push(`## ${chapter.title}`, '', content, '');
    }
    const content = parts.join('\n');
    await writeText(path.join(paths.booksDir, bookId, 'export', 'book.md'), content);
    return { fileName: 'book.md', content };
  }

  private async replaceMainCharacterName(bookId: string, newName: string) {
    const nextName = newName.trim();
    if (!nextName) {
      throw new Error('新角色名不能为空');
    }

    const [characters, chapters] = await Promise.all([this.books.getCharacters(bookId), this.books.getChapterIndex(bookId)]);
    const mainCharacter = characters.find((item) => item.roleType === 'main');
    if (!mainCharacter) {
      throw new Error('当前还没有主角角色卡');
    }

    const oldName = mainCharacter.name.trim();
    if (!oldName) {
      throw new Error('主角角色卡名字为空，无法批量替换');
    }
    if (oldName === nextName) {
      return {
        updatedCharacter: { ...mainCharacter, name: nextName, updatedAt: new Date().toISOString() },
        renameSummary: {
          oldName,
          newName: nextName,
          chapterIds: [],
          chapterCount: 0,
          characterId: mainCharacter.id
        }
      };
    }

    const changedChapterIds: string[] = [];
    for (const chapter of chapters) {
      const content = await this.books.getChapterContent(bookId, chapter.fileName);
      if (!content.includes(oldName)) {
        continue;
      }
      const nextContent = content.split(oldName).join(nextName);
      if (nextContent === content) {
        continue;
      }

      await this.books.createChapterVersion(bookId, chapter.id, content, {
        source: 'manual_backup_before_replace_character_name',
        userCommand: `把主角名字统一改成 ${nextName}`,
        note: `批量改名前自动备份：${oldName} -> ${nextName}`
      });
      await this.workbench.saveChapter(bookId, chapter.id, nextContent, chapter.title);
      await this.books.createChapterVersion(bookId, chapter.id, nextContent, {
        source: 'manual_replace_character_name',
        userCommand: `把主角名字统一改成 ${nextName}`,
        note: `批量改名后版本：${oldName} -> ${nextName}`
      });
      changedChapterIds.push(chapter.id);
    }

    const updatedCharacter: CharacterCard = {
      ...mainCharacter,
      name: nextName,
      updatedAt: new Date().toISOString()
    };
    await this.workbench.saveCharacters(
      bookId,
      characters.map((item) => (item.id === mainCharacter.id ? updatedCharacter : item))
    );

    return {
      updatedCharacter,
      renameSummary: {
        oldName,
        newName: nextName,
        chapterIds: changedChapterIds,
        chapterCount: changedChapterIds.length,
        characterId: mainCharacter.id
      }
    };
  }

  private async updateCharacterSetting(bookId: string, parsed: CommandParseResult) {
    const field = parsed.args?.field;
    const value = parsed.args?.value?.trim();
    if (!field || !value) {
      return {
        command: parsed.command,
        status: 'needs-input' as const,
        intent: parsed.intent,
        message: '请把命令说完整，例如：把角色林清雪的目标改成复仇，或把主角当前状态改成重伤未愈。',
        parsed
      };
    }

    const characters = await this.books.getCharacters(bookId);
    const target = parsed.args?.useMainCharacter
      ? characters.find((item) => item.roleType === 'main')
      : characters.find((item) => item.name.trim() === parsed.args?.characterName?.trim());

    if (!target) {
      throw new Error(parsed.args?.useMainCharacter ? '当前还没有主角角色卡' : `未找到角色：${parsed.args?.characterName ?? '未知角色'}`);
    }

    const updatedCharacter: CharacterCard = {
      ...target,
      [field]: value,
      updatedAt: new Date().toISOString()
    };
    await this.workbench.saveCharacters(
      bookId,
      characters.map((item) => (item.id === target.id ? updatedCharacter : item))
    );

    return {
      command: parsed.command,
      status: 'done' as const,
      intent: parsed.intent,
      message: `已把${target.name}的${characterFieldLabel[field]}更新为新内容。`,
      parsed,
      updatedCharacter
    };
  }

  async execute(bookId: string, input: CommandExecuteInput): Promise<CommandExecuteResult> {
    const parsed = await this.parser.parse(bookId, input.command);

    try {
      switch (parsed.intent) {
        case 'generate':
        case 'rewrite':
        case 'polish':
        case 'audit':
        case 'continuity-check':
        case 'hype-check':
          return this.buildPreviewResult(bookId, parsed, parsed.intent);
        case 'preview-context':
          return this.buildPreviewResult(bookId, parsed, 'generate');
        case 'export-book': {
          const exportResult = await this.exportBook(bookId);
          return {
            command: parsed.command,
            status: 'done',
            intent: parsed.intent,
            message: '全书已导出到本地 export 目录。',
            parsed,
            exportResult
          };
        }
        case 'export-chapter': {
          const chapterId = await this.resolveChapterId(bookId, input.chapterId);
          if (!chapterId) {
            return {
              command: parsed.command,
              status: 'needs-input',
              intent: parsed.intent,
              message: '当前还没有可导出的章节，请先选择或创建章节。',
              parsed
            };
          }
          const exportResult = await this.exportChapter(bookId, chapterId);
          return {
            command: parsed.command,
            status: 'done',
            intent: parsed.intent,
            message: '当前章节已导出到本地 export 目录。',
            parsed,
            exportResult
          };
        }
        case 'postwrite-suggestions': {
          const chapterId = await this.resolveChapterId(bookId, input.chapterId);
          const postwriteSuggestions = await this.reports.postwriteSuggestions(bookId, chapterId);
          return {
            command: parsed.command,
            status: 'done',
            intent: parsed.intent,
            message: '写后资料更新建议已生成。',
            parsed,
            postwriteSuggestions
          };
        }
        case 'create-chapter': {
          const created = await this.workbench.createChapter(bookId);
          const savedChapter = await this.workbench.getChapterDetail(bookId, created.id);
          return {
            command: parsed.command,
            status: 'done',
            intent: parsed.intent,
            message: `已创建新章节：${created.title}。`,
            parsed,
            savedChapter
          };
        }
        case 'generate-chapter-goal': {
          const chapterGoal = await this.chapterGoals.suggestGoal(bookId);
          return {
            command: parsed.command,
            status: 'done',
            intent: parsed.intent,
            message: `已生成章节目标卡建议：${chapterGoal.title}。`,
            parsed,
            chapterGoal
          };
        }
        case 'save-chapter': {
          const chapterId = await this.resolveChapterId(bookId, input.chapterId);
          if (!chapterId) {
            return {
              command: parsed.command,
              status: 'needs-input',
              intent: parsed.intent,
              message: '当前还没有章节可保存，请先创建或选择章节。',
              parsed
            };
          }
          const savedChapterMeta = await this.workbench.saveChapter(
            bookId,
            chapterId,
            input.currentChapter?.content ?? '',
            input.currentChapter?.title
          );
          const savedChapter = await this.workbench.getChapterDetail(bookId, savedChapterMeta.id);
          return {
            command: parsed.command,
            status: 'done',
            intent: parsed.intent,
            message: '当前章节已保存到本地文件。',
            parsed,
            savedChapter
          };
        }
        case 'restore-latest-version': {
          const chapterId = await this.resolveChapterId(bookId, input.chapterId);
          if (!chapterId) {
            return {
              command: parsed.command,
              status: 'needs-input',
              intent: parsed.intent,
              message: '当前还没有章节，无法恢复上一个版本。',
              parsed
            };
          }
          const versions = await this.workbench.listChapterVersions(bookId, chapterId);
          const latestVersion = versions[0];
          if (!latestVersion) {
            return {
              command: parsed.command,
              status: 'needs-input',
              intent: parsed.intent,
              message: '当前章节还没有历史版本可恢复。',
              parsed
            };
          }
          const restored = await this.workbench.restoreChapterVersion(bookId, chapterId, latestVersion.versionId);
          return {
            command: parsed.command,
            status: 'done',
            intent: parsed.intent,
            message: `已恢复最近一个历史版本，并自动备份当前内容。`,
            parsed,
            restored,
            savedChapter: restored.chapter
          };
        }
        case 'delete-chapter': {
          const chapterId = await this.resolveChapterId(bookId, input.chapterId);
          if (!chapterId) {
            return {
              command: parsed.command,
              status: 'needs-input',
              intent: parsed.intent,
              message: '当前还没有章节可删除。',
              parsed
            };
          }
          const deleted = await this.workbench.deleteChapter(bookId, chapterId);
          return {
            command: parsed.command,
            status: 'done',
            intent: parsed.intent,
            message: '当前章节已删除。',
            parsed,
            deleted
          };
        }
        case 'replace-character-name': {
          const replaceName = parsed.args?.replaceName?.trim();
          if (!replaceName) {
            return {
              command: parsed.command,
              status: 'needs-input',
              intent: parsed.intent,
              message: '请给出新的主角名字，例如：把主角名字统一改成林曜。',
              parsed
            };
          }
          const result = await this.replaceMainCharacterName(bookId, replaceName);
          return {
            command: parsed.command,
            status: 'done',
            intent: parsed.intent,
            message: `已把主角名字从 ${result.renameSummary.oldName} 统一改成 ${result.renameSummary.newName}，共更新 ${result.renameSummary.chapterCount} 个章节。`,
            parsed,
            updatedCharacter: result.updatedCharacter,
            renameSummary: result.renameSummary
          };
        }
        case 'update-character-setting':
          return this.updateCharacterSetting(bookId, parsed);
        case 'open-characters':
          return {
            command: parsed.command,
            status: parsed.message.includes('还没有给出角色、字段和新内容') ? 'needs-input' : 'done',
            intent: parsed.intent,
            message: parsed.message.includes('还没有给出角色、字段和新内容')
              ? '请直接说出要修改的角色、字段和新内容，例如：把角色林清雪的目标改成复仇。'
              : '已定位到角色卡相关操作。',
            parsed
          };
        case 'open-plot-threads':
        case 'open-status':
        case 'open-world':
        case 'open-rules':
        case 'open-outline':
        case 'open-summary':
        case 'open-chapter-goals':
        case 'open-templates':
        case 'open-version-history':
          return {
            command: parsed.command,
            status: 'done',
            intent: parsed.intent,
            message: parsed.message,
            parsed
          };
        default:
          return {
            command: parsed.command,
            status: 'needs-input',
            intent: parsed.intent,
            message: parsed.message,
            parsed
          };
      }
    } catch (error) {
      return {
        command: parsed.command,
        status: 'failed',
        intent: parsed.intent,
        message: error instanceof Error ? error.message : '命令执行失败',
        parsed
      };
    }
  }
}
