export type ThemeMode = 'light' | 'dark' | 'system';

export type BookMeta = {
  id: string;
  title: string;
  genre: string;
  plannedChapters: number;
  targetWordsPerChapter: number;
  description: string;
  createdAt: string;
  updatedAt: string;
  totalChapters: number;
  totalWords: number;
  currentChapterId?: string;
  preferredModelId?: string;
  theme?: ThemeMode;
};

export type ChapterIndexEntry = {
  id: string;
  number: number;
  title: string;
  fileName: string;
  wordCount: number;
  summary?: string;
  createdAt: string;
  updatedAt: string;
  latestVersionId?: string;
  status: 'draft' | 'generated' | 'rewritten' | 'audited';
};

export type CharacterCard = {
  id: string;
  name: string;
  roleType: 'main' | 'supporting';
  summary: string;
  personality: string;
  goal: string;
  relationships: string;
  currentState: string;
  notes: string;
  updatedAt: string;
};

export type PlotThread = {
  id: string;
  title: string;
  description: string;
  status: 'planned' | 'seeded' | 'progressing' | 'resolved';
  relatedChapterIds: string[];
  notes?: string;
  updatedAt: string;
};

export type ChapterGoalCard = {
  id: string;
  chapterId?: string;
  chapterNumber?: number;
  title: string;
  plotGoal: string;
  emotionGoal: string;
  conflictGoal: string;
  appearingCharacters: string[];
  mustAdvanceThreads: string[];
  mustResolveThreads: string[];
  requiredInfo: string[];
  forbiddenContent: string[];
  endingHook: string;
  targetWords: number;
  notes: string;
  status: 'draft' | 'confirmed' | 'used';
  createdAt: string;
  updatedAt: string;
};

export type WorkflowStep = {
  key: string;
  label: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
  startedAt?: string;
  finishedAt?: string;
  message?: string;
};

export type WorkflowRun = {
  id: string;
  bookId: string;
  chapterId?: string;
  type:
    | 'generate'
    | 'rewrite'
    | 'polish'
    | 'audit'
    | 'continuity-check'
    | 'hype-check'
    | 'import'
    | 'postwrite-update';
  status: 'pending' | 'running' | 'completed' | 'failed' | 'interrupted' | 'cancelled';
  startedAt: string;
  finishedAt?: string;
  userCommand?: string;
  modelId?: string;
  templateId?: string;
  stepIndex: number;
  steps: WorkflowStep[];
  resultRefs?: string[];
  error?: {
    step: string;
    message: string;
  };
};

export type ModelProvider = {
  id: string;
  name: string;
  apiBase: string;
  apiKey: string;
  detectedModels: string[];
  selectedModel?: string;
  lastProbeAt?: string;
  lastProbeStatus?: 'success' | 'failed';
};

export type DefaultModelSelection = {
  providerId: string;
  modelId: string;
};

export type PromptTemplate = {
  id: string;
  name: string;
  taskType:
    | 'command_parse'
    | 'chapter_generate'
    | 'chapter_rewrite'
    | 'chapter_polish'
    | 'chapter_audit'
    | 'continuity_check'
    | 'hype_check'
    | 'import_classify'
    | 'postwrite_update'
    | 'chapter_goal_suggest';
  systemPrompt: string;
  userPrompt: string;
  variables: string[];
  version: number;
  isDefault: boolean;
  updatedAt: string;
};

export type DashboardSummary = {
  meta: BookMeta;
  unresolvedPlotThreads: number;
  plotThreadCounts: Record<'planned' | 'seeded' | 'progressing' | 'resolved', number>;
  mainCharacterSummaries: Array<Pick<CharacterCard, 'id' | 'name' | 'currentState'>>;
  recentChapters: ChapterIndexEntry[];
  pendingAuditChapters: ChapterIndexEntry[];
  recentRuns: WorkflowRun[];
  recentFailedRuns: WorkflowRun[];
};

export type MarkdownCards = {
  status: string;
  world: string;
  rules: string;
  outline: string;
  summary: string;
};

export type ChapterDetail = {
  chapter: ChapterIndexEntry;
  content: string;
};

export type WorkbenchData = {
  meta: BookMeta;
  chapters: ChapterIndexEntry[];
  currentChapterId?: string;
  currentChapter?: ChapterDetail;
  characters: CharacterCard[];
  plotThreads: PlotThread[];
  chapterGoals: ChapterGoalCard[];
  markdownCards: MarkdownCards;
  templates: PromptTemplate[];
  workflowRuns: WorkflowRun[];
};

export type BookRecord = {
  meta: BookMeta;
  chapters: ChapterIndexEntry[];
};

export type PreflightResult = {
  canProceed: boolean;
  blockers: string[];
  warnings: string[];
  suggestions: string[];
};

export type ContextPreview = {
  meta: Pick<BookMeta, 'id' | 'title' | 'genre' | 'plannedChapters' | 'targetWordsPerChapter'>;
  effectiveTargetWordsPerChapter: number;
  currentChapter?: { id: string; title: string; wordCount: number };
  previousChapter?: { id: string; title: string; wordCount: number };
  recentChapters: Array<{ id: string; title: string; wordCount: number }>;
  chapterGoal?: ChapterGoalCard;
  mainCharacters: Array<Pick<CharacterCard, 'id' | 'name' | 'currentState'>>;
  characterCount: number;
  unresolvedPlotThreads: number;
  plotThreadSummary: Array<Pick<PlotThread, 'id' | 'title' | 'status'>>;
  statusSummary: string;
  worldSummary: string;
  rulesSummary: string;
  outlineSummary: string;
  summarySummary: string;
  templateName: string;
  model?: { providerId: string; providerName: string; modelId: string };
};

export type WorkflowPreviewResponse = {
  preflight: PreflightResult;
  preview?: ContextPreview;
};

export type PostwriteBatchResult = {
  suggestions: PostwriteSuggestion[];
  pendingSuggestions: PostwriteSuggestion[];
  appliedResults: PostwriteSuggestionActionResult[];
  error?: string;
};

export type WorkflowChapterResponse = {
  run: WorkflowRun;
  chapter: ChapterDetail;
  preview: ContextPreview;
  postwrite?: PostwriteBatchResult;
};

export type WorkflowRunEvent = {
  eventId: string;
  kind: 'workflow-run-updated';
  bookId: string;
  run: WorkflowRun;
  sentAt: string;
};

export type CommandParseIntent =
  | 'generate'
  | 'rewrite'
  | 'polish'
  | 'audit'
  | 'continuity-check'
  | 'hype-check'
  | 'export-chapter'
  | 'export-book'
  | 'preview-context'
  | 'postwrite-suggestions'
  | 'create-chapter'
  | 'generate-chapter-goal'
  | 'open-characters'
  | 'open-plot-threads'
  | 'open-status'
  | 'open-world'
  | 'open-rules'
  | 'open-outline'
  | 'open-summary'
  | 'open-chapter-goals'
  | 'open-templates'
  | 'open-version-history'
  | 'restore-latest-version'
  | 'save-chapter'
  | 'delete-chapter'
  | 'replace-character-name'
  | 'update-character-setting'
  | 'unknown';

export type CharacterSettingField = 'summary' | 'personality' | 'goal' | 'relationships' | 'currentState' | 'notes';

export type CommandParseResult = {
  command: string;
  normalizedCommand: string;
  intent: CommandParseIntent;
  source: 'rule' | 'model' | 'fallback';
  confidence: 'high' | 'medium' | 'low';
  message: string;
  args?: {
    replaceName?: string;
    characterName?: string;
    useMainCharacter?: boolean;
    field?: CharacterSettingField;
    value?: string;
  };
};

export type CommandParseInput = {
  command: string;
};

export type CommandExecuteInput = {
  command: string;
  chapterId?: string;
  currentChapter?: {
    title?: string;
    content?: string;
  };
  options?: {
    previewMode?: boolean;
  };
};

export type CommandExecuteResult = {
  command: string;
  status: 'done' | 'preview-required' | 'needs-input' | 'failed';
  intent: CommandParseIntent;
  message: string;
  parsed: CommandParseResult;
  workflowType?: 'generate' | 'rewrite' | 'polish' | 'audit' | 'continuity-check' | 'hype-check';
  preview?: WorkflowPreviewResponse;
  exportResult?: { fileName: string; content: string };
  postwriteSuggestions?: PostwriteSuggestion[];
  savedChapter?: ChapterDetail;
  restored?: RestoreChapterVersionResponse;
  deleted?: DeleteChapterResponse;
  updatedCharacter?: CharacterCard;
  chapterGoal?: ChapterGoalCard;
  renameSummary?: {
    oldName: string;
    newName: string;
    chapterIds: string[];
    chapterCount: number;
    characterId: string;
  };
};

export type ChapterVersionMeta = {
  versionId: string;
  chapterId: string;
  createdAt: string;
  source: string;
  modelId?: string;
  templateId?: string;
  userCommand?: string;
  note?: string;
  fileName: string;
};

export type ChapterVersionDetail = {
  meta: ChapterVersionMeta;
  content: string;
};

export type RestoreChapterVersionResponse = {
  chapter: ChapterDetail;
  restoredFrom: ChapterVersionMeta;
  backupVersion: ChapterVersionMeta;
};

export type DeleteChapterResponse = {
  deletedChapterId: string;
  nextSelectedChapterId?: string;
};

export type ReportRecord = {
  id: string;
  type: 'audit' | 'continuity-check' | 'hype-check';
  chapterId?: string;
  title: string;
  fileName: string;
  createdAt: string;
  content: string;
};

export type PromptTemplateUpdateInput = {
  templates: PromptTemplate[];
};

export type PostwriteSuggestion = {
  id: string;
  type: 'character_state' | 'story_status' | 'plot_thread_update' | 'summary_update' | 'timeline_note' | 'world_rule_update';
  targetRef: string;
  currentValue?: string;
  suggestedValue: string;
  reason: string;
};

export type PostwriteSuggestionApplyInput = {
  chapterId?: string;
  suggestion: PostwriteSuggestion;
  editedValue?: string;
};

export type PostwriteSuggestionRejectInput = {
  chapterId?: string;
  suggestion: PostwriteSuggestion;
  reason?: string;
};

export type PostwriteSuggestionActionResult = {
  run: WorkflowRun;
  suggestionId: string;
  action: 'accepted' | 'rejected';
  targetRef: string;
  appliedValue?: string;
  reason?: string;
};

export type ImportTargetType =
  | 'characters'
  | 'plotThreads'
  | 'status'
  | 'world'
  | 'rules'
  | 'outline'
  | 'summary'
  | 'unknown';

export type ImportPreviewItem = {
  id: string;
  sourcePath: string;
  fileName: string;
  detectedType: ImportTargetType;
  confidence: 'high' | 'medium' | 'low';
  preview: string;
  content: string;
};

export type ImportPreviewResponse = {
  sourcePath: string;
  items: ImportPreviewItem[];
};

export type ImportApplyInput = {
  sourcePath: string;
  items: Array<{
    id: string;
    targetType: Exclude<ImportTargetType, 'unknown'>;
    content: string;
  }>;
};

export type ImportApplyResult = {
  imported: Array<{
    id: string;
    sourcePath: string;
    targetType: Exclude<ImportTargetType, 'unknown'>;
    targetRef: string;
  }>;
};

export type CreateBookInput = {
  title: string;
  genre: string;
  plannedChapters: number;
  targetWordsPerChapter: number;
  description: string;
};
