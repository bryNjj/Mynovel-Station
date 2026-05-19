import type { PromptTemplate } from '../domain/types.js';

const now = () => new Date().toISOString();

export const createDefaultTemplates = (): PromptTemplate[] => [
  {
    id: 'chapter_generate',
    name: '生成下一章',
    taskType: 'chapter_generate',
    systemPrompt: '你是中文长篇小说写作助手。只输出可直接进入正文编辑区的小说正文。',
    userPrompt: '书籍信息:\n{{bookMeta}}\n\n章节索引:\n{{chapterIndex}}\n\n当前章节:\n{{currentChapter}}\n\n上一章:\n{{previousChapter}}\n\n最近章节:\n{{recentChapters}}\n\n章节目标卡:\n{{chapterGoal}}\n\n角色卡:\n{{characters}}\n\n状态卡:\n{{statusCard}}\n\n伏笔池:\n{{plotThreads}}\n\n世界观:\n{{world}}\n\n规则:\n{{rules}}\n\n卷纲:\n{{outline}}\n\nSummary:\n{{summary}}\n\n请生成下一章正文。',
    variables: ['bookMeta', 'chapterIndex', 'currentChapter', 'previousChapter', 'recentChapters', 'chapterGoal', 'characters', 'statusCard', 'plotThreads', 'world', 'rules', 'outline', 'summary'],
    version: 1,
    isDefault: true,
    updatedAt: now()
  },
  {
    id: 'chapter_rewrite',
    name: '重写本章',
    taskType: 'chapter_rewrite',
    systemPrompt: '你是中文小说重写助手。只输出重写后的正文。',
    userPrompt: '请基于完整上下文重写当前章节。\n{{currentChapter}}',
    variables: ['currentChapter'],
    version: 1,
    isDefault: true,
    updatedAt: now()
  },
  {
    id: 'chapter_audit',
    name: '审计本章',
    taskType: 'chapter_audit',
    systemPrompt: '你是中文小说审计助手。输出结构化审计结论。',
    userPrompt: '请审计当前章节，并结合设定资料提出问题与建议。\n{{currentChapter}}',
    variables: ['currentChapter'],
    version: 1,
    isDefault: true,
    updatedAt: now()
  },
  {
    id: 'continuity_check',
    name: '连续性检查',
    taskType: 'continuity_check',
    systemPrompt: '你是中文小说连续性检查助手。输出问题列表、严重程度、原因与建议。',
    userPrompt: '检查当前章节与前文、设定之间的连续性。\n{{currentChapter}}',
    variables: ['currentChapter', 'previousChapter', 'recentChapters', 'characters', 'statusCard', 'plotThreads', 'world', 'rules', 'outline', 'summary'],
    version: 1,
    isDefault: true,
    updatedAt: now()
  },
  {
    id: 'hype_check',
    name: '爽点期待点检测',
    taskType: 'hype_check',
    systemPrompt: '你是中文网文爽点与期待点检测助手。',
    userPrompt: '分析本章的爽点、期待点、情绪推进、冲突推进与读者动力。\n{{currentChapter}}',
    variables: ['currentChapter', 'recentChapters', 'characters', 'statusCard', 'plotThreads', 'world', 'rules', 'outline', 'summary'],
    version: 1,
    isDefault: true,
    updatedAt: now()
  },
  {
    id: 'postwrite_update',
    name: '写后资料更新建议',
    taskType: 'postwrite_update',
    systemPrompt:
      '你是中文小说资料维护助手。你必须只输出 JSON 数组。数组元素字段仅允许 type、targetRef、reason、suggestedValue。type 只能是 summary_update、plot_thread_update、character_state、story_status、timeline_note、world_rule_update。只有在当前章节明确带来设定变化时才输出 world_rule_update。不要输出解释文字，不要输出 markdown。',
    userPrompt:
      '请根据以下资料，为当前章节生成写后更新建议。只返回需要更新的项目，没变化的资料不要输出。\n\n当前章节：\n{{currentChapter}}\n\n上一章：\n{{previousChapter}}\n\n最近章节：\n{{recentChapters}}\n\n角色卡：\n{{characters}}\n\n状态卡：\n{{statusCard}}\n\n伏笔池：\n{{plotThreads}}\n\n世界观：\n{{world}}\n\n规则：\n{{rules}}\n\n卷纲：\n{{outline}}\n\nSummary：\n{{summary}}',
    variables: ['currentChapter', 'previousChapter', 'recentChapters', 'characters', 'statusCard', 'plotThreads', 'world', 'rules', 'outline', 'summary'],
    version: 1,
    isDefault: true,
    updatedAt: now()
  },
  {
    id: 'command_parse',
    name: '自然语言命令解析',
    taskType: 'command_parse',
    systemPrompt: '你是中文小说工作台命令解析器。输出意图与参数。',
    userPrompt: '请解析用户命令: {{userCommand}}',
    variables: ['userCommand'],
    version: 1,
    isDefault: true,
    updatedAt: now()
  },
  {
    id: 'import_classify',
    name: '智能导入归类',
    taskType: 'import_classify',
    systemPrompt: '你是中文小说资料导入分类助手。',
    userPrompt: '请根据文件内容判断资料类型。',
    variables: ['userCommand'],
    version: 1,
    isDefault: true,
    updatedAt: now()
  },
  {
    id: 'chapter_goal_suggest',
    name: '章节目标卡建议',
    taskType: 'chapter_goal_suggest',
    systemPrompt: '你是中文小说章节目标规划助手。输出章节目标卡建议。',
    userPrompt: '请根据卷纲、Summary、上一章和伏笔池生成章节目标卡建议。',
    variables: ['previousChapter', 'plotThreads', 'outline', 'summary'],
    version: 1,
    isDefault: true,
    updatedAt: now()
  }
];
