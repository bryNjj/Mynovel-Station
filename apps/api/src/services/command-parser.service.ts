import type { CharacterSettingField, CommandParseIntent, CommandParseResult, PromptTemplate } from '../domain/types.js';
import { BookRepository } from '../storage/book.repository.js';
import { ModelService } from './model.service.js';

const normalizeCommand = (value: string) => value.trim().replace(/\s+/g, ' ');

const characterSettingFieldMap: Array<{ keywords: string[]; field: CharacterSettingField }> = [
  { keywords: ['简介', '概述'], field: 'summary' },
  { keywords: ['性格'], field: 'personality' },
  { keywords: ['目标', '目的'], field: 'goal' },
  { keywords: ['关系', '人际关系'], field: 'relationships' },
  { keywords: ['状态', '当前状态', '近况'], field: 'currentState' },
  { keywords: ['备注', '笔记', '说明'], field: 'notes' }
];

const resolveCharacterSettingField = (label: string): CharacterSettingField | undefined => {
  const normalized = label.trim();
  return characterSettingFieldMap.find((item) => item.keywords.includes(normalized))?.field;
};

const createResult = (
  command: string,
  intent: CommandParseIntent,
  source: CommandParseResult['source'],
  confidence: CommandParseResult['confidence'],
  message: string,
  args?: CommandParseResult['args']
): CommandParseResult => ({
  command,
  normalizedCommand: normalizeCommand(command),
  intent,
  source,
  confidence,
  message,
  args
});

export class CommandParserService {
  constructor(
    private readonly books: BookRepository,
    private readonly models: ModelService
  ) {}

  private parseByRule(command: string): CommandParseResult | null {
    const normalized = normalizeCommand(command);

    if (['继续写', '写下一章', '接着写', '继续写下一章', '帮我写下一章'].includes(normalized)) {
      return createResult(command, 'generate', 'rule', 'high', '已识别为生成下一章。');
    }

    if (['润色本章', '润色这一章', '修改本章', '优化本章文风', '把这章润一下'].includes(normalized)) {
      return createResult(command, 'polish', 'rule', 'high', '已识别为润色当前章节。');
    }

    if (['重写本章', '重写这一章', '重写当前章节', '把这章重写一下'].includes(normalized)) {
      return createResult(command, 'rewrite', 'rule', 'high', '已识别为重写当前章节。');
    }

    if (['帮我审一下这章', '审计本章', '审一下这章', '看看这章有没有问题'].includes(normalized)) {
      return createResult(command, 'audit', 'rule', 'high', '已识别为审计当前章节。');
    }

    if (['检查一下前后矛盾', '检查连续性', '看看这章有没有前后矛盾', '检查伏笔有没有断', '检查一下时间线', '检查设定冲突'].includes(normalized)) {
      return createResult(command, 'continuity-check', 'rule', 'high', '已识别为连续性检查。');
    }

    if (['爽点检测', '爽点 / 期待点检测', '检查爽点', '看看读者期待点', '分析这章爽点'].includes(normalized)) {
      return createResult(command, 'hype-check', 'rule', 'high', '已识别为爽点 / 期待点检测。');
    }

    if (['导出本章', '把这一章导出来'].includes(normalized)) {
      return createResult(command, 'export-chapter', 'rule', 'high', '已识别为导出当前章节。');
    }

    if (['导出全书', '导出整本书'].includes(normalized)) {
      return createResult(command, 'export-book', 'rule', 'high', '已识别为导出全书。');
    }

    if (['这次 ai 会读哪些资料', '这次 AI 会读哪些资料', '查看上下文', '上下文预览', '这次会用到哪些资料'].includes(normalized)) {
      return createResult(command, 'preview-context', 'rule', 'high', '已识别为查看上下文预览。');
    }

    if (['写完后帮我更新资料卡', '生成写后建议', '更新资料卡建议', '分析写后资料更新'].includes(normalized)) {
      return createResult(command, 'postwrite-suggestions', 'rule', 'high', '已识别为生成写后资料更新建议。');
    }

    if (['新建章节', '创建章节', '新建空章节', '创建新章节'].includes(normalized)) {
      return createResult(command, 'create-chapter', 'rule', 'high', '已识别为新建章节。');
    }

    if (['打开角色卡', '查看角色卡', '看看角色卡'].includes(normalized)) {
      return createResult(command, 'open-characters', 'rule', 'high', '已识别为打开角色卡。');
    }

    if (['打开伏笔池', '查看伏笔池'].includes(normalized)) {
      return createResult(command, 'open-plot-threads', 'rule', 'high', '已识别为打开伏笔池。');
    }

    if (['打开状态卡', '查看状态卡'].includes(normalized)) {
      return createResult(command, 'open-status', 'rule', 'high', '已识别为打开状态卡。');
    }

    if (['打开世界观', '查看世界观'].includes(normalized)) {
      return createResult(command, 'open-world', 'rule', 'high', '已识别为打开世界观。');
    }

    if (['打开规则', '查看规则'].includes(normalized)) {
      return createResult(command, 'open-rules', 'rule', 'high', '已识别为打开规则。');
    }

    if (['打开卷纲', '查看卷纲', '查看大纲'].includes(normalized)) {
      return createResult(command, 'open-outline', 'rule', 'high', '已识别为打开卷纲。');
    }

    if (['打开 summary', '查看 summary', '查看总结', '打开总结'].includes(normalized)) {
      return createResult(command, 'open-summary', 'rule', 'high', '已识别为打开 Summary。');
    }

    if (['打开提示词模板', '查看提示词模板', '编辑提示词模板'].includes(normalized)) {
      return createResult(command, 'open-templates', 'rule', 'high', '已识别为打开提示词模板。');
    }

    if (['修改角色设定'].includes(normalized)) {
      return createResult(command, 'update-character-setting', 'rule', 'high', '已识别到角色设定修改，但你还没有给出角色、字段和新内容。');
    }

    if (['章节目标卡', '打开章节目标卡', '查看章节目标卡'].includes(normalized)) {
      return createResult(command, 'open-chapter-goals', 'rule', 'high', '已识别为打开章节目标卡。');
    }

    if (['生成下一章目标', '生成章节目标卡', '帮我生成章节目标卡'].includes(normalized)) {
      return createResult(command, 'generate-chapter-goal', 'rule', 'high', '已识别为生成章节目标卡建议。');
    }

    if (['查看版本历史', '版本历史', '打开版本历史'].includes(normalized)) {
      return createResult(command, 'open-version-history', 'rule', 'high', '已识别为查看版本历史。');
    }

    if (['恢复上一个版本', '回退到上一个版本'].includes(normalized)) {
      return createResult(command, 'restore-latest-version', 'rule', 'high', '已识别为恢复最近一个历史版本。');
    }

    if (['保存本章', '保存章节', '保存当前章节'].includes(normalized)) {
      return createResult(command, 'save-chapter', 'rule', 'high', '已识别为保存当前章节。');
    }

    if (['删除章节', '删除本章', '删掉这一章'].includes(normalized)) {
      return createResult(command, 'delete-chapter', 'rule', 'high', '已识别为删除当前章节。');
    }

    const renameMatch = normalized.match(/^把主角名字统一改成\s+(.+)$/i);
    if (renameMatch) {
      return createResult(command, 'replace-character-name', 'rule', 'high', `已识别为把主角名字统一改成 ${renameMatch[1]}。`, {
        replaceName: renameMatch[1]
      });
    }

    const mainCharacterSettingMatch = normalized.match(/^把主角(.+?)改成(.+)$/i);
    if (mainCharacterSettingMatch) {
      const field = resolveCharacterSettingField(mainCharacterSettingMatch[1]);
      if (!field) {
        return createResult(command, 'update-character-setting', 'rule', 'medium', '已识别到主角设定修改，但字段暂不支持。当前支持：简介、性格、目标、关系、状态、备注。', {
          useMainCharacter: true,
          value: mainCharacterSettingMatch[2].trim()
        });
      }
      return createResult(command, 'update-character-setting', 'rule', 'high', `已识别为修改主角${mainCharacterSettingMatch[1]}。`, {
        useMainCharacter: true,
        field,
        value: mainCharacterSettingMatch[2].trim()
      });
    }

    const characterSettingMatch = normalized.match(/^把角色(.+?)的(.+?)改成(.+)$/i);
    if (characterSettingMatch) {
      const field = resolveCharacterSettingField(characterSettingMatch[2]);
      if (!field) {
        return createResult(command, 'update-character-setting', 'rule', 'medium', '已识别到角色设定修改，但字段暂不支持。当前支持：简介、性格、目标、关系、状态、备注。', {
          characterName: characterSettingMatch[1].trim(),
          value: characterSettingMatch[3].trim()
        });
      }
      return createResult(command, 'update-character-setting', 'rule', 'high', `已识别为修改角色 ${characterSettingMatch[1].trim()} 的${characterSettingMatch[2].trim()}。`, {
        characterName: characterSettingMatch[1].trim(),
        field,
        value: characterSettingMatch[3].trim()
      });
    }

    return null;
  }

  private async loadTemplate(bookId: string): Promise<PromptTemplate | null> {
    const templates = await this.books.getTemplates(bookId);
    return templates.find((item) => item.taskType === 'command_parse') ?? null;
  }

  private sanitizeModelResult(command: string, raw: string): CommandParseResult {
    try {
      const parsed = JSON.parse(raw) as Partial<CommandParseResult>;
      const intent = parsed.intent ?? 'unknown';
      const source = parsed.source === 'model' ? 'model' : 'fallback';
      const confidence = parsed.confidence === 'high' || parsed.confidence === 'medium' ? parsed.confidence : 'low';
      const message = typeof parsed.message === 'string' && parsed.message.trim() ? parsed.message.trim() : '模型已解析命令，但结果可信度较低。';
      return {
        command,
        normalizedCommand: normalizeCommand(command),
        intent,
        source,
        confidence,
        message,
        args: parsed.args
      };
    } catch {
      return createResult(command, 'unknown', 'fallback', 'low', '当前命令没有命中规则，模型兜底解析也没有返回可执行结果。');
    }
  }

  private async parseByModel(bookId: string, command: string): Promise<CommandParseResult | null> {
    const [template, resolvedModel] = await Promise.all([
      this.loadTemplate(bookId),
      this.models.getResolvedDefaultModel()
    ]);

    if (!template || !resolvedModel?.provider || !resolvedModel.modelId) {
      return null;
    }

    const prompt = template.userPrompt.replace('{{userCommand}}', command);
    const response = await fetch(`${resolvedModel.provider.apiBase.replace(/\/+$/g, '')}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${resolvedModel.provider.apiKey}`
      },
      body: JSON.stringify({
        model: resolvedModel.modelId,
        messages: [
          { role: 'system', content: `${template.systemPrompt}\n你必须只输出 JSON，字段包括 intent、confidence、message，可选 args。intent 只能是 generate、rewrite、polish、audit、continuity-check、hype-check、export-chapter、export-book、preview-context、postwrite-suggestions、open-characters、open-chapter-goals、open-version-history、restore-latest-version、save-chapter、delete-chapter、replace-character-name、update-character-setting、unknown。args 可包含 replaceName、characterName、useMainCharacter、field、value。` },
          { role: 'user', content: prompt }
        ],
        temperature: 0
      })
    });

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) {
      return null;
    }

    return this.sanitizeModelResult(command, content);
  }

  async parse(bookId: string, command: string): Promise<CommandParseResult> {
    const trimmed = command.trim();
    if (!trimmed) {
      return createResult(command, 'unknown', 'fallback', 'low', '命令不能为空，请直接输入你想执行的写作动作。');
    }

    const ruleResult = this.parseByRule(trimmed);
    if (ruleResult) {
      return ruleResult;
    }

    const modelResult = await this.parseByModel(bookId, trimmed);
    if (modelResult) {
      return modelResult;
    }

    return createResult(
      trimmed,
      'unknown',
      'fallback',
      'low',
      '当前支持生成、重写、润色、审计、连续性检查、爽点检测、导出、上下文预览、写后建议、新建章节、主角改名、角色设定修改、章节目标卡、版本历史、恢复上一个版本、保存章节，以及打开角色卡/伏笔池/状态卡/世界观/规则/卷纲/Summary/提示词模板等命令。请把命令说得更接近这些动作。'
    );
  }
}
