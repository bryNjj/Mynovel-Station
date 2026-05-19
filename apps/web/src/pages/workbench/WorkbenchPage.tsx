import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Drawer,
  Form,
  Input,
  Layout,
  List,
  Modal,
  Popconfirm,
  Select,
  Segmented,
  Space,
  Spin,
  Tabs,
  Tag,
  Typography
} from 'antd';
import type {
  ChapterDetail,
  ChapterGoalCard,
  ChapterVersionDetail,
  CommandExecuteResult,
  ContextPreview,
  CharacterCard,
  ImportPreviewItem,
  ModelProvider,
  ImportTargetType,
  PlotThread,
  PostwriteSuggestion,
  PromptTemplate,
  ReportRecord,
  WorkbenchData,
  WorkflowChapterResponse,
  WorkflowRunEvent
} from '@mynovel/shared/types';
import { useNavigate, useParams } from 'react-router-dom';
import {
  applyImport,
  applyPostwriteSuggestion,
  createChapter,
  cancelWorkflowRun,
  deleteChapter,
  executeWorkbenchCommand,
  exportBook,
  exportChapter,
  generateNextChapter,
  getChapter,
  getAuditPreview,
  getChapterVersionDetail,
  getChapterVersions,
  getContinuityPreview,
  getGeneratePreview,
  getHypePreview,
  getPolishPreview,
  getPostwriteSuggestions,
  getRewritePreview,
  getWorkbench,
  listPromptTemplates,
  polishChapter,
  previewImport,
  rejectPostwriteSuggestion,
  resetPromptTemplates,
  restoreChapterVersion,
  rewriteChapter,
  runAuditReport,
  runContinuityCheck,
  runHypeCheck,
  saveChapter,
  subscribeWorkbenchEvents,
  saveChapterGoals,
  saveCharacters,
  saveMarkdownCard,
  savePlotThreads,
  savePromptTemplates
} from '../../api/workbench';
import {
  createProvider,
  getDefaultModel,
  listProviders,
  probeProvider,
  refreshProvider,
  selectProviderModel,
  setDefaultModel
} from '../../api/models';
import { useWorkbenchStore } from '../../stores/workbench.store';

const { Sider, Content } = Layout;
const { Title, Text, Paragraph } = Typography;

const promptTemplateOptions: Array<{ label: string; value: PromptTemplate['taskType'] }> = [
  { label: '生成下一章', value: 'chapter_generate' },
  { label: '重写本章', value: 'chapter_rewrite' },
  { label: '润色本章', value: 'chapter_polish' },
  { label: '审计本章', value: 'chapter_audit' },
  { label: '连续性检查', value: 'continuity_check' },
  { label: '爽点检测', value: 'hype_check' },
  { label: '智能导入归类', value: 'import_classify' },
  { label: '写后资料更新', value: 'postwrite_update' },
  { label: '命令解析', value: 'command_parse' },
  { label: '目标卡建议', value: 'chapter_goal_suggest' }
];

const isAbortError = (error: unknown) => error instanceof Error && error.name === 'AbortError';

const buildDiffLines = (currentValue: string, compareValue: string) => {
  const currentLines = currentValue.split(/\r?\n/);
  const compareLines = compareValue.split(/\r?\n/);
  const max = Math.max(currentLines.length, compareLines.length);

  return Array.from({ length: max }, (_, index) => {
    const currentLine = currentLines[index] ?? '';
    const compareLine = compareLines[index] ?? '';

    if (currentLine === compareLine) {
      return { type: 'same' as const, left: compareLine, right: currentLine, key: `line-${index}` };
    }

    if (!compareLine && currentLine) {
      return { type: 'added' as const, left: '', right: currentLine, key: `line-${index}` };
    }

    if (compareLine && !currentLine) {
      return { type: 'removed' as const, left: compareLine, right: '', key: `line-${index}` };
    }

    return { type: 'changed' as const, left: compareLine, right: currentLine, key: `line-${index}` };
  });
};

export const WorkbenchPage = () => {
  const { bookId = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { message } = App.useApp();
  const { activeView, setActiveView, selectedChapterId, setSelectedChapterId } = useWorkbenchStore();
  const [chapterTitle, setChapterTitle] = useState('');
  const [chapterContent, setChapterContent] = useState('');
  const [command, setCommand] = useState('');
  const [modelDrawerOpen, setModelDrawerOpen] = useState(false);
  const [importDrawerOpen, setImportDrawerOpen] = useState(false);
  const [importSourcePath, setImportSourcePath] = useState('');
  const [importPreviewItems, setImportPreviewItems] = useState<ImportPreviewItem[]>([]);
  const [importTargetDrafts, setImportTargetDrafts] = useState<Record<string, Exclude<ImportTargetType, 'unknown'>>>({});
  const [importContentDrafts, setImportContentDrafts] = useState<Record<string, string>>({});
  const [versionModalOpen, setVersionModalOpen] = useState(false);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [contextPreview, setContextPreview] = useState<ContextPreview | null>(null);
  const [previewWarnings, setPreviewWarnings] = useState<string[]>([]);
  const [previewBlockers, setPreviewBlockers] = useState<string[]>([]);
  const [pendingWorkflowType, setPendingWorkflowType] = useState<'generate' | 'rewrite' | 'polish' | 'audit' | 'continuity-check' | 'hype-check'>('generate');
  const [selectedTargetWordsPerChapter, setSelectedTargetWordsPerChapter] = useState<number>();
  const [providerForm] = Form.useForm<{ name: string; apiBase: string; apiKey: string }>();
  const [markdownDraft, setMarkdownDraft] = useState<Record<'status' | 'world' | 'rules' | 'outline' | 'summary', string>>({
    status: '',
    world: '',
    rules: '',
    outline: '',
    summary: ''
  });
  const [charactersDraft, setCharactersDraft] = useState<CharacterCard[]>([]);
  const [plotThreadsDraft, setPlotThreadsDraft] = useState<PlotThread[]>([]);
  const [chapterGoalsDraft, setChapterGoalsDraft] = useState<ChapterGoalCard[]>([]);
  const [templatesDraft, setTemplatesDraft] = useState<PromptTemplate[]>([]);
  const [selectedTemplateType, setSelectedTemplateType] = useState<PromptTemplate['taskType']>('chapter_generate');
  const [reportResult, setReportResult] = useState<ReportRecord | null>(null);
  const [exportResult, setExportResult] = useState<{ fileName: string; content: string } | null>(null);
  const [postwriteSuggestions, setPostwriteSuggestions] = useState<PostwriteSuggestion[]>([]);
  const [postwriteDrafts, setPostwriteDrafts] = useState<Record<string, string>>({});
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);
  const [versionDetail, setVersionDetail] = useState<ChapterVersionDetail | null>(null);
  const [probedProviderDraft, setProbedProviderDraft] = useState<{ apiBase: string; models: string[] } | null>(null);
  const [isWorkflowCardCollapsed, setIsWorkflowCardCollapsed] = useState(false);
  const activeWorkflowRequestRef = useRef<AbortController | null>(null);

  const workbenchQuery = useQuery({
    queryKey: ['workbench', bookId],
    queryFn: () => getWorkbench(bookId),
    enabled: Boolean(bookId)
  });

  const currentChapterQuery = useQuery({
    queryKey: ['chapter', bookId, selectedChapterId],
    queryFn: () => getChapter(bookId, selectedChapterId!),
    enabled: Boolean(bookId && selectedChapterId)
  });

  const providersQuery = useQuery({
    queryKey: ['model-providers'],
    queryFn: listProviders
  });

  const defaultModelQuery = useQuery({
    queryKey: ['default-model'],
    queryFn: getDefaultModel
  });

  const chapterVersionsQuery = useQuery({
    queryKey: ['chapter-versions', bookId, selectedChapterId],
    queryFn: () => getChapterVersions(bookId, selectedChapterId!),
    enabled: Boolean(bookId && selectedChapterId && versionModalOpen)
  });

  const chapterVersionDetailQuery = useQuery({
    queryKey: ['chapter-version-detail', bookId, selectedChapterId, selectedVersionId],
    queryFn: () => getChapterVersionDetail(bookId, selectedChapterId!, selectedVersionId!),
    enabled: Boolean(bookId && selectedChapterId && selectedVersionId && versionModalOpen),
    staleTime: 0
  });

  const templatesQuery = useQuery({
    queryKey: ['prompt-templates', bookId],
    queryFn: () => listPromptTemplates(bookId),
    enabled: Boolean(bookId)
  });

  const workflowRuns = workbenchQuery.data?.workflowRuns ?? [];
  const defaultTargetWordsPerChapter = workbenchQuery.data?.meta.targetWordsPerChapter;
  const targetWordOptions = useMemo(() => {
    const values = [1500, 2000, 2500, 3000, 4000];
    if (defaultTargetWordsPerChapter && !values.includes(defaultTargetWordsPerChapter)) {
      values.push(defaultTargetWordsPerChapter);
    }
    return [...values].sort((left, right) => left - right).map((value) => ({
      label: value === defaultTargetWordsPerChapter ? `${value} 字（书籍默认）` : `${value} 字`,
      value
    }));
  }, [defaultTargetWordsPerChapter]);

  useEffect(() => {
    if (!workbenchQuery.data) {
      return;
    }

    const nextSelected = selectedChapterId ?? workbenchQuery.data.currentChapterId ?? workbenchQuery.data.chapters.at(-1)?.id;
    if (nextSelected && nextSelected !== selectedChapterId) {
      setSelectedChapterId(nextSelected);
    }
    setMarkdownDraft(workbenchQuery.data.markdownCards);
    setCharactersDraft(workbenchQuery.data.characters);
    setPlotThreadsDraft(workbenchQuery.data.plotThreads);
    setChapterGoalsDraft(workbenchQuery.data.chapterGoals);
  }, [selectedChapterId, setSelectedChapterId, workbenchQuery.data]);

  useEffect(() => {
    if (defaultTargetWordsPerChapter) {
      setSelectedTargetWordsPerChapter(defaultTargetWordsPerChapter);
    }
  }, [bookId, defaultTargetWordsPerChapter]);

  useEffect(() => {
    const current = currentChapterQuery.data ?? workbenchQuery.data?.currentChapter;
    if (!current) {
      setChapterTitle('');
      setChapterContent('');
      return;
    }

    setChapterTitle(current.chapter.title);
    setChapterContent(current.content);
  }, [currentChapterQuery.data, workbenchQuery.data?.currentChapter]);

  useEffect(() => {
    if (!templatesQuery.data) {
      return;
    }
    setTemplatesDraft(templatesQuery.data);
    if (!templatesQuery.data.some((item) => item.taskType === selectedTemplateType)) {
      setSelectedTemplateType(templatesQuery.data[0]?.taskType ?? 'chapter_generate');
    }
  }, [selectedTemplateType, templatesQuery.data]);

  useEffect(() => {
    if (!bookId) {
      return;
    }

    const source = subscribeWorkbenchEvents(bookId, (event: WorkflowRunEvent) => {
      queryClient.setQueryData<WorkbenchData | undefined>(['workbench', bookId], (current) => {
        if (!current) {
          return current;
        }

        const nextRuns = [...current.workflowRuns];
        const existingIndex = nextRuns.findIndex((item) => item.id === event.run.id);
        if (existingIndex === -1) {
          nextRuns.unshift(event.run);
        } else {
          nextRuns[existingIndex] = event.run;
        }
        nextRuns.sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());

        return {
          ...current,
          currentChapterId:
            event.run.status === 'completed' && event.run.type === 'generate' && event.run.chapterId
              ? event.run.chapterId
              : current.currentChapterId,
          workflowRuns: nextRuns
        };
      });

      if (event.run.status === 'completed' && event.run.type === 'generate' && event.run.chapterId) {
        setSelectedChapterId(event.run.chapterId);
        setActiveView('chapter');
      }

      if (['completed', 'failed', 'cancelled', 'interrupted'].includes(event.run.status)) {
        void queryClient.invalidateQueries({ queryKey: ['workbench', bookId] });
        if (event.run.chapterId) {
          void queryClient.invalidateQueries({ queryKey: ['chapter', bookId, event.run.chapterId] });
          void queryClient.invalidateQueries({ queryKey: ['chapter-versions', bookId, event.run.chapterId] });
        }
        if (selectedChapterId && selectedChapterId !== event.run.chapterId) {
          void queryClient.invalidateQueries({ queryKey: ['chapter', bookId, selectedChapterId] });
          void queryClient.invalidateQueries({ queryKey: ['chapter-versions', bookId, selectedChapterId] });
        }
      }
    });

    return () => {
      source.close();
    };
  }, [bookId, queryClient, selectedChapterId]);

  useEffect(() => {
    setVersionDetail(chapterVersionDetailQuery.data ?? null);
  }, [chapterVersionDetailQuery.data]);

  useEffect(() => {
    if (!versionModalOpen) {
      setSelectedVersionId(null);
      setVersionDetail(null);
      return;
    }

    const firstVersionId = chapterVersionsQuery.data?.[0]?.versionId;
    if (firstVersionId && firstVersionId !== selectedVersionId) {
      setSelectedVersionId(firstVersionId);
    }
  }, [chapterVersionsQuery.data, selectedVersionId, versionModalOpen]);

  const saveChapterMutation = useMutation({
    mutationFn: (payload: { chapterId: string; title?: string; content: string }) => saveChapter(bookId, payload.chapterId, payload),
    onSuccess: async (_, variables) => {
      message.success('章节已保存到本地文件');
      await queryClient.invalidateQueries({ queryKey: ['workbench', bookId] });
      await queryClient.invalidateQueries({ queryKey: ['chapter', bookId, variables.chapterId] });
    }
  });

  const createChapterMutation = useMutation({
    mutationFn: () => createChapter(bookId),
    onSuccess: async (chapter) => {
      message.success('已创建新章节');
      setSelectedChapterId((chapter as ChapterDetail['chapter']).id);
      await queryClient.invalidateQueries({ queryKey: ['workbench', bookId] });
    }
  });

  const saveMarkdownMutation = useMutation({
    mutationFn: ({ name, content }: { name: 'status' | 'world' | 'rules' | 'outline' | 'summary'; content: string }) => saveMarkdownCard(bookId, name, content),
    onSuccess: async () => {
      message.success('资料卡已保存');
      await queryClient.invalidateQueries({ queryKey: ['workbench', bookId] });
    }
  });

  const saveCharactersMutation = useMutation({
    mutationFn: () => saveCharacters(bookId, charactersDraft),
    onSuccess: async () => {
      message.success('角色卡已保存');
      await queryClient.invalidateQueries({ queryKey: ['workbench', bookId] });
    }
  });

  const savePlotThreadsMutation = useMutation({
    mutationFn: () => savePlotThreads(bookId, plotThreadsDraft),
    onSuccess: async () => {
      message.success('伏笔池已保存');
      await queryClient.invalidateQueries({ queryKey: ['workbench', bookId] });
    }
  });

  const saveChapterGoalsMutation = useMutation({
    mutationFn: () => saveChapterGoals(bookId, chapterGoalsDraft),
    onSuccess: async () => {
      message.success('章节目标卡已保存');
      await queryClient.invalidateQueries({ queryKey: ['workbench', bookId] });
    }
  });

  const saveTemplatesMutation = useMutation({
    mutationFn: () => savePromptTemplates(bookId, { templates: templatesDraft }),
    onSuccess: async () => {
      message.success('提示词模板已保存到本地');
      await queryClient.invalidateQueries({ queryKey: ['prompt-templates', bookId] });
      await queryClient.invalidateQueries({ queryKey: ['workbench', bookId] });
    }
  });

  const resetTemplatesMutation = useMutation({
    mutationFn: () => resetPromptTemplates(bookId),
    onSuccess: async (templates) => {
      setTemplatesDraft(templates);
      message.success('提示词模板已恢复默认');
      await queryClient.invalidateQueries({ queryKey: ['prompt-templates', bookId] });
      await queryClient.invalidateQueries({ queryKey: ['workbench', bookId] });
    }
  });

  const previewMutation = useMutation({
    mutationFn: ({ workflowType }: { workflowType: 'generate' | 'rewrite' | 'polish' | 'audit' | 'continuity-check' | 'hype-check' }) => {
      if (workflowType === 'rewrite') {
        return getRewritePreview(bookId);
      }
      if (workflowType === 'polish') {
        return getPolishPreview(bookId);
      }
      if (workflowType === 'audit') {
        return getAuditPreview(bookId);
      }
      if (workflowType === 'continuity-check') {
        return getContinuityPreview(bookId);
      }
      if (workflowType === 'hype-check') {
        return getHypePreview(bookId);
      }
      return getGeneratePreview(bookId, { requestedTargetWords: selectedTargetWordsPerChapter });
    },
    onSuccess: (result, variables) => {
      setPendingWorkflowType(variables.workflowType);
      setPreviewWarnings(result.preflight.warnings);
      setPreviewBlockers(result.preflight.blockers);
      setContextPreview(result.preview ?? null);
      setPreviewModalOpen(true);
    }
  });

  const applyExecutedCommand = async (result: CommandExecuteResult) => {
    if (result.status === 'preview-required' && result.preview) {
      setPendingWorkflowType(result.workflowType ?? 'generate');
      setPreviewWarnings(result.preview.preflight.warnings);
      setPreviewBlockers(result.preview.preflight.blockers);
      setContextPreview(result.preview.preview ?? null);
      setPreviewModalOpen(true);
      message.success(result.message);
      return;
    }

    if (result.status === 'needs-input') {
      message.info(result.message);
      if (result.intent === 'open-characters' || result.intent === 'update-character-setting') {
        setActiveView('characters');
      }
      return;
    }

    if (result.status === 'failed') {
      message.error(result.message);
      return;
    }

    message.success(result.message);

    if (result.intent === 'open-characters') {
      setActiveView('characters');
      return;
    }

    if (result.intent === 'open-plot-threads') {
      setActiveView('plotThreads');
      return;
    }

    if (result.intent === 'open-status') {
      setActiveView('status');
      return;
    }

    if (result.intent === 'open-world') {
      setActiveView('world');
      return;
    }

    if (result.intent === 'open-rules') {
      setActiveView('rules');
      return;
    }

    if (result.intent === 'open-outline') {
      setActiveView('outline');
      return;
    }

    if (result.intent === 'open-summary') {
      setActiveView('summary');
      return;
    }

    if (result.intent === 'open-templates') {
      setActiveView('templates');
      return;
    }

    if (result.intent === 'open-chapter-goals') {
      setActiveView('chapterGoals');
      return;
    }

    if (result.intent === 'open-version-history') {
      setVersionModalOpen(true);
      return;
    }

    if (result.exportResult) {
      setExportResult(result.exportResult);
      setActiveView('export');
    }

    if (result.postwriteSuggestions) {
      setPostwriteSuggestions(result.postwriteSuggestions);
      setPostwriteDrafts(Object.fromEntries(result.postwriteSuggestions.map((item) => [item.id, item.suggestedValue])));
      setActiveView('postwriteSuggestions');
    }

    if (result.savedChapter) {
      setSelectedChapterId(result.savedChapter.chapter.id);
      setChapterTitle(result.savedChapter.chapter.title);
      setChapterContent(result.savedChapter.content);
      setActiveView('chapter');
    }

    if (result.chapterGoal) {
      setActiveView('chapterGoals');
    }

    if (result.restored) {
      setVersionModalOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['chapter-versions', bookId, result.restored.chapter.chapter.id] });
    }

    if (result.deleted) {
      setSelectedChapterId(result.deleted.nextSelectedChapterId);
      if (!result.deleted.nextSelectedChapterId) {
        setChapterTitle('');
        setChapterContent('');
      }
    }

    await queryClient.invalidateQueries({ queryKey: ['workbench', bookId] });
    if (result.savedChapter) {
      await queryClient.invalidateQueries({ queryKey: ['chapter', bookId, result.savedChapter.chapter.id] });
    }
    if (result.chapterGoal) {
      await queryClient.invalidateQueries({ queryKey: ['workbench', bookId] });
    }
    if (selectedChapterId && result.intent === 'replace-character-name') {
      await queryClient.invalidateQueries({ queryKey: ['chapter', bookId, selectedChapterId] });
      await queryClient.invalidateQueries({ queryKey: ['chapter-versions', bookId, selectedChapterId] });
    }
  };

  const executeCommandMutation = useMutation({
    mutationFn: (rawCommand: string) =>
      executeWorkbenchCommand(bookId, {
        command: rawCommand,
        chapterId: selectedChapterId ?? undefined,
        currentChapter: {
          title: chapterTitle,
          content: chapterContent
        }
      }),
    onSuccess: (result) => {
      void applyExecutedCommand(result);
    },
    onError: (error) => {
      message.error(error instanceof Error ? error.message : '命令执行失败');
    }
  });

  const cancelWorkflowMutation = useMutation({
    mutationFn: (runId: string) => cancelWorkflowRun(bookId, runId),
    onSuccess: async () => {
      activeWorkflowRequestRef.current?.abort();
      clearWorkflowRequestController();
      message.success('已请求终止当前工作流');
      await queryClient.invalidateQueries({ queryKey: ['workbench', bookId] });
    },
    onError: (error) => {
      message.error(error instanceof Error ? error.message : '终止工作流失败');
    }
  });

  const generateMutation = useMutation({
    mutationFn: () => {
      const controller = createWorkflowRequestController();
      return generateNextChapter(
        bookId,
        {
          userCommand: command || '写下一章',
          requestedTitle: chapterTitle || undefined,
          requestedTargetWords: selectedTargetWordsPerChapter
        },
        { signal: controller.signal }
      );
    },
    onSuccess: async (result) => {
      clearWorkflowRequestController();
      setSelectedChapterId(result.chapter.chapter.id);
      setPreviewModalOpen(false);
      setCommand('');
      await queryClient.invalidateQueries({ queryKey: ['workbench', bookId] });
      await queryClient.invalidateQueries({ queryKey: ['chapter', bookId, result.chapter.chapter.id] });
      if (!handlePostwriteResult(result.postwrite)) {
        message.success('新章节已生成并保存到本地');
      }
    },
    onError: (error) => {
      clearWorkflowRequestController();
      if (isAbortError(error)) {
        return;
      }
      message.error(error instanceof Error ? error.message : '生成章节失败');
    }
  });

  const rewriteMutation = useMutation({
    mutationFn: () => {
      const controller = createWorkflowRequestController();
      return rewriteChapter(bookId, { userCommand: command || '重写本章' }, { signal: controller.signal });
    },
    onSuccess: async (result) => {
      clearWorkflowRequestController();
      setSelectedChapterId(result.chapter.chapter.id);
      setChapterTitle(result.chapter.chapter.title);
      setChapterContent(result.chapter.content);
      setPreviewModalOpen(false);
      setCommand('');
      await queryClient.invalidateQueries({ queryKey: ['workbench', bookId] });
      await queryClient.invalidateQueries({ queryKey: ['chapter', bookId, result.chapter.chapter.id] });
      await queryClient.invalidateQueries({ queryKey: ['chapter-versions', bookId, result.chapter.chapter.id] });
      if (!handlePostwriteResult(result.postwrite)) {
        message.success('当前章节已重写并保存到本地');
      }
    },
    onError: (error) => {
      clearWorkflowRequestController();
      if (isAbortError(error)) {
        return;
      }
      message.error(error instanceof Error ? error.message : '重写章节失败');
    }
  });

  const polishMutation = useMutation({
    mutationFn: () => {
      const controller = createWorkflowRequestController();
      return polishChapter(bookId, { userCommand: command || '润色本章' }, { signal: controller.signal });
    },
    onSuccess: async (result) => {
      clearWorkflowRequestController();
      setSelectedChapterId(result.chapter.chapter.id);
      setChapterTitle(result.chapter.chapter.title);
      setChapterContent(result.chapter.content);
      setPreviewModalOpen(false);
      setCommand('');
      await queryClient.invalidateQueries({ queryKey: ['workbench', bookId] });
      await queryClient.invalidateQueries({ queryKey: ['chapter', bookId, result.chapter.chapter.id] });
      await queryClient.invalidateQueries({ queryKey: ['chapter-versions', bookId, result.chapter.chapter.id] });
      if (!handlePostwriteResult(result.postwrite)) {
        message.success('当前章节已润色并保存到本地');
      }
    },
    onError: (error) => {
      clearWorkflowRequestController();
      if (isAbortError(error)) {
        return;
      }
      message.error(error instanceof Error ? error.message : '润色章节失败');
    }
  });

  const auditMutation = useMutation({
    mutationFn: () => {
      const controller = createWorkflowRequestController();
      return runAuditReport(bookId, selectedChapterId ? { chapterId: selectedChapterId } : undefined, { signal: controller.signal });
    },
    onSuccess: (result) => {
      clearWorkflowRequestController();
      setPreviewModalOpen(false);
      setReportResult(result);
      setActiveView('report');
      message.success('审计报告已生成并保存到本地');
    },
    onError: (error) => {
      clearWorkflowRequestController();
      if (isAbortError(error)) {
        return;
      }
      message.error(error instanceof Error ? error.message : '审计失败');
    }
  });

  const continuityMutation = useMutation({
    mutationFn: () => {
      const controller = createWorkflowRequestController();
      return runContinuityCheck(bookId, selectedChapterId ? { chapterId: selectedChapterId } : undefined, { signal: controller.signal });
    },
    onSuccess: (result) => {
      clearWorkflowRequestController();
      setPreviewModalOpen(false);
      setReportResult(result);
      setActiveView('report');
      message.success('连续性检查报告已生成并保存到本地');
    },
    onError: (error) => {
      clearWorkflowRequestController();
      if (isAbortError(error)) {
        return;
      }
      message.error(error instanceof Error ? error.message : '连续性检查失败');
    }
  });

  const hypeMutation = useMutation({
    mutationFn: () => {
      const controller = createWorkflowRequestController();
      return runHypeCheck(bookId, selectedChapterId ? { chapterId: selectedChapterId } : undefined, { signal: controller.signal });
    },
    onSuccess: (result) => {
      clearWorkflowRequestController();
      setPreviewModalOpen(false);
      setReportResult(result);
      setActiveView('report');
      message.success('爽点检测报告已生成并保存到本地');
    },
    onError: (error) => {
      clearWorkflowRequestController();
      if (isAbortError(error)) {
        return;
      }
      message.error(error instanceof Error ? error.message : '爽点检测失败');
    }
  });

  const postwriteMutation = useMutation({
    mutationFn: () => getPostwriteSuggestions(bookId, selectedChapterId ? { chapterId: selectedChapterId } : undefined),
    onSuccess: (result) => {
      setPostwriteSuggestions(result);
      setPostwriteDrafts(Object.fromEntries(result.map((item) => [item.id, item.suggestedValue])));
      setActiveView('postwriteSuggestions');
      message.success('写后资料更新建议已生成');
    },
    onError: (error) => {
      message.error(error instanceof Error ? error.message : '写后建议生成失败');
    }
  });

  const applyPostwriteMutation = useMutation({
    mutationFn: ({ suggestion, editedValue }: { suggestion: PostwriteSuggestion; editedValue?: string }) =>
      applyPostwriteSuggestion(bookId, {
        chapterId: selectedChapterId,
        suggestion,
        editedValue
      }),
    onSuccess: async (result) => {
      setPostwriteSuggestions((current) => current.filter((item) => item.id !== result.suggestionId));
      setPostwriteDrafts((current) => {
        const next = { ...current };
        delete next[result.suggestionId];
        return next;
      });
      message.success('写后建议已写回本地资料');
      await queryClient.invalidateQueries({ queryKey: ['workbench', bookId] });
    },
    onError: (error) => {
      message.error(error instanceof Error ? error.message : '写后建议应用失败');
    }
  });

  const rejectPostwriteMutation = useMutation({
    mutationFn: ({ suggestion }: { suggestion: PostwriteSuggestion }) =>
      rejectPostwriteSuggestion(bookId, {
        chapterId: selectedChapterId,
        suggestion
      }),
    onSuccess: async (result) => {
      setPostwriteSuggestions((current) => current.filter((item) => item.id !== result.suggestionId));
      setPostwriteDrafts((current) => {
        const next = { ...current };
        delete next[result.suggestionId];
        return next;
      });
      message.success('已拒绝该写后建议，并记录到工作流');
      await queryClient.invalidateQueries({ queryKey: ['workbench', bookId] });
    },
    onError: (error) => {
      message.error(error instanceof Error ? error.message : '写后建议拒绝失败');
    }
  });

  const previewImportMutation = useMutation({
    mutationFn: () => previewImport(bookId, importSourcePath),
    onSuccess: (result) => {
      setImportPreviewItems(result.items);
      setImportTargetDrafts(
        Object.fromEntries(
          result.items
            .filter((item) => item.detectedType !== 'unknown')
            .map((item) => [item.id, item.detectedType as Exclude<ImportTargetType, 'unknown'>])
        )
      );
      setImportContentDrafts(Object.fromEntries(result.items.map((item) => [item.id, item.content])));
      message.success(`已生成 ${result.items.length} 条导入预览`);
    },
    onError: (error) => {
      message.error(error instanceof Error ? error.message : '导入预览失败');
    }
  });

  const applyImportMutation = useMutation({
    mutationFn: () =>
      applyImport(bookId, {
        sourcePath: importSourcePath,
        items: importPreviewItems
          .map((item) => {
            const targetType = importTargetDrafts[item.id];
            if (!targetType) {
              return null;
            }
            return {
              id: item.id,
              targetType,
              content: importContentDrafts[item.id] ?? item.content
            };
          })
          .filter(Boolean) as Array<{ id: string; targetType: Exclude<ImportTargetType, 'unknown'>; content: string }>
      }),
    onSuccess: async (result) => {
      message.success(`已写入 ${result.imported.length} 条资料`);
      setImportDrawerOpen(false);
      setImportPreviewItems([]);
      setImportTargetDrafts({});
      setImportContentDrafts({});
      setImportSourcePath('');
      await queryClient.invalidateQueries({ queryKey: ['workbench', bookId] });
    },
    onError: (error) => {
      message.error(error instanceof Error ? error.message : '确认导入失败');
    }
  });

  const exportChapterMutation = useMutation({
    mutationFn: () => exportChapter(bookId, selectedChapterId!),
    onSuccess: (result) => {
      setExportResult(result);
      setActiveView('export');
      message.success(`本章已导出到 ${result.fileName}`);
    },
    onError: (error) => {
      message.error(error instanceof Error ? error.message : '导出本章失败');
    }
  });

  const exportBookMutation = useMutation({
    mutationFn: () => exportBook(bookId),
    onSuccess: (result) => {
      setExportResult(result);
      setActiveView('export');
      message.success(`全书已导出到 ${result.fileName}`);
    },
    onError: (error) => {
      message.error(error instanceof Error ? error.message : '导出全书失败');
    }
  });

  const restoreVersionMutation = useMutation({
    mutationFn: (versionId: string) => restoreChapterVersion(bookId, selectedChapterId!, versionId),
    onSuccess: async (result) => {
      setVersionDetail({ meta: result.restoredFrom, content: result.chapter.content });
      setSelectedVersionId(result.restoredFrom.versionId);
      setChapterTitle(result.chapter.chapter.title);
      setChapterContent(result.chapter.content);
      setVersionModalOpen(false);
      setActiveView('chapter');
      message.success(`已恢复历史版本，并自动备份为 ${result.backupVersion.versionId}`);
      await queryClient.invalidateQueries({ queryKey: ['workbench', bookId] });
      await queryClient.invalidateQueries({ queryKey: ['chapter', bookId, selectedChapterId] });
      await queryClient.invalidateQueries({ queryKey: ['chapter-versions', bookId, selectedChapterId] });
    },
    onError: (error) => {
      message.error(error instanceof Error ? error.message : '恢复历史版本失败');
    }
  });

  const deleteChapterMutation = useMutation({
    mutationFn: () => deleteChapter(bookId, selectedChapterId!),
    onSuccess: async (result) => {
      setSelectedChapterId(result.nextSelectedChapterId);
      setVersionModalOpen(false);
      setActiveView('chapter');
      message.success('章节已删除');
      await queryClient.invalidateQueries({ queryKey: ['workbench', bookId] });
      if (result.nextSelectedChapterId) {
        await queryClient.invalidateQueries({ queryKey: ['chapter', bookId, result.nextSelectedChapterId] });
      }
    },
    onError: (error) => {
      message.error(error instanceof Error ? error.message : '删除章节失败');
    }
  });

  const createProviderMutation = useMutation({
    mutationFn: createProvider,
    onSuccess: async (provider, variables) => {
      message.success('模型配置已保存');
      queryClient.setQueryData<ModelProvider[] | undefined>(['model-providers'], (current) => {
        const nextProvider: ModelProvider =
          probedProviderDraft
            ? {
                ...provider,
                apiBase: probedProviderDraft.apiBase,
                detectedModels: probedProviderDraft.models,
                selectedModel: provider.selectedModel ?? probedProviderDraft.models[0],
                lastProbeAt: new Date().toISOString(),
                lastProbeStatus: 'success'
              }
            : provider;

        if (!current?.length) {
          return [nextProvider];
        }

        const existingIndex = current.findIndex((item) => item.id === provider.id);
        if (existingIndex === -1) {
          return [...current, nextProvider];
        }

        return current.map((item) => (item.id === provider.id ? nextProvider : item));
      });
      providerForm.resetFields();
      setProbedProviderDraft(null);
      await queryClient.invalidateQueries({ queryKey: ['model-providers'] });
    }
  });

  const refreshProviderMutation = useMutation({
    mutationFn: refreshProvider,
    onSuccess: async (provider) => {
      queryClient.setQueryData<ModelProvider[] | undefined>(['model-providers'], (current) =>
        current?.map((item) => (item.id === provider.id ? provider : item)) ?? [provider]
      );
      message.success('模型列表已更新');
      await queryClient.invalidateQueries({ queryKey: ['model-providers'] });
    },
    onError: (error) => {
      message.error(error instanceof Error ? error.message : '模型探测失败');
    }
  });

  const selectModelMutation = useMutation({
    mutationFn: ({ providerId, modelId }: { providerId: string; modelId: string }) => selectProviderModel(providerId, modelId),
    onSuccess: async (provider) => {
      queryClient.setQueryData<ModelProvider[] | undefined>(['model-providers'], (current) =>
        current?.map((item) => (item.id === provider.id ? provider : item)) ?? [provider]
      );
      await queryClient.invalidateQueries({ queryKey: ['model-providers'] });
    }
  });

  const setDefaultModelMutation = useMutation({
    mutationFn: setDefaultModel,
    onSuccess: async () => {
      message.success('默认模型已设置');
      await queryClient.invalidateQueries({ queryKey: ['default-model'] });
      await queryClient.invalidateQueries({ queryKey: ['workbench', bookId] });
    }
  });

  const probeMutation = useMutation({
    mutationFn: probeProvider,
    onSuccess: (result) => {
      const normalizedApiBase = result.resolvedUrl.replace(/\/(v1\/models|models)$/, '');
      setProbedProviderDraft({ apiBase: normalizedApiBase, models: result.models });
      message.success(`探测成功，发现 ${result.models.length} 个模型`);
      providerForm.setFieldValue('apiBase', normalizedApiBase);
    },
    onError: (error) => {
      setProbedProviderDraft(null);
      message.error(error instanceof Error ? error.message : '探测失败');
    }
  });

  const currentChapter = currentChapterQuery.data ?? workbenchQuery.data?.currentChapter;

  const leftLogs = useMemo(() => {
    const runs = workbenchQuery.data?.workflowRuns ?? [];
    if (!runs.length) {
      return ['还没有工作流记录，后续生成/重写/审计都会真实写入这里。'];
    }
    return runs.slice(0, 10).map((run) => `${run.type} · ${run.status} · ${new Date(run.startedAt).toLocaleString()}`);
  }, [workbenchQuery.data?.workflowRuns]);

  const activeWorkflowRun = useMemo(() => {
    const sortedRuns = [...workflowRuns].sort(
      (left, right) => new Date(right.startedAt).getTime() - new Date(left.startedAt).getTime()
    );
    return sortedRuns.find((run) => run.status === 'running') ?? sortedRuns[0];
  }, [workflowRuns]);
  const isWorkflowAwaitingConfirmation = previewModalOpen && !workflowRuns.some((run) => run.status === 'running');

  const selectedTemplate = templatesDraft.find((item) => item.taskType === selectedTemplateType);
  const versionDiffLines = useMemo(
    () => (versionDetail ? buildDiffLines(chapterContent, versionDetail.content) : []),
    [chapterContent, versionDetail]
  );

  const setSelectedTemplateField = (field: keyof PromptTemplate, value: string | string[] | number | boolean) => {
    setTemplatesDraft((current) =>
      current.map((item) => (item.taskType === selectedTemplateType ? { ...item, [field]: value } : item))
    );
  };

  const createWorkflowRequestController = () => {
    activeWorkflowRequestRef.current?.abort();
    const controller = new AbortController();
    activeWorkflowRequestRef.current = controller;
    return controller;
  };

  const clearWorkflowRequestController = () => {
    activeWorkflowRequestRef.current = null;
  };

  const handlePostwriteResult = (postwrite: WorkflowChapterResponse['postwrite']) => {
    if (!postwrite) {
      return false;
    }

    if (postwrite.pendingSuggestions.length > 0) {
      setPostwriteSuggestions(postwrite.pendingSuggestions);
      setPostwriteDrafts(Object.fromEntries(postwrite.pendingSuggestions.map((item) => [item.id, item.suggestedValue])));
      setActiveView('postwriteSuggestions');
      message.success(`正文已保存，已自动更新 ${postwrite.appliedResults.length} 项资料，另有 ${postwrite.pendingSuggestions.length} 项待确认`);
      if (postwrite.error) {
        message.warning(`写后自动更新部分失败：${postwrite.error}`);
      }
      return true;
    }

    if (postwrite.appliedResults.length > 0) {
      message.success(`正文已保存，写后资料已自动更新 ${postwrite.appliedResults.length} 项`);
      if (postwrite.error) {
        message.warning(`写后自动更新部分失败：${postwrite.error}`);
      }
      return true;
    }

    if (postwrite.error) {
      message.warning(`正文已保存，但写后资料自动更新失败：${postwrite.error}`);
      return true;
    }

    return false;
  };

  const handleCommand = () => {
    const value = command.trim();
    if (!value) {
      message.info('请输入你想执行的写作动作。');
      return;
    }

    executeCommandMutation.mutate(value);
    setCommand('');
  };

  const renderCenter = () => {
    if (workbenchQuery.isLoading) {
      return <Spin size='large' />;
    }

    if (activeView === 'chapter') {
      return (
        <Space direction='vertical' size={16} style={{ width: '100%' }}>
          <Input value={chapterTitle} onChange={(event) => setChapterTitle(event.target.value)} placeholder='章节标题' />
          <Input.TextArea
            value={chapterContent}
            onChange={(event) => setChapterContent(event.target.value)}
            rows={28}
            placeholder='这里显示当前章节正文。生成后会直接出现内容。'
          />
          <Space>
            <Button
              type='primary'
              disabled={!selectedChapterId}
              loading={saveChapterMutation.isPending}
              onClick={() => selectedChapterId && saveChapterMutation.mutate({ chapterId: selectedChapterId, title: chapterTitle, content: chapterContent })}
            >
              保存本章
            </Button>
            <Button onClick={() => createChapterMutation.mutate()} loading={createChapterMutation.isPending}>新建章节</Button>
            <Popconfirm
              title='确认删除当前章节？'
              description='删除后会移除章节正文和该章节的版本目录，此操作不可撤销。'
              okText='确认删除'
              cancelText='取消'
              okButtonProps={{ danger: true, loading: deleteChapterMutation.isPending }}
              onConfirm={() => deleteChapterMutation.mutate()}
              disabled={!selectedChapterId}
            >
              <Button danger disabled={!selectedChapterId} loading={deleteChapterMutation.isPending}>
                删除本章
              </Button>
            </Popconfirm>
          </Space>
        </Space>
      );
    }

    if (activeView === 'characters') {
      return (
        <Card title='角色卡'>
          <Input.TextArea
            rows={28}
            value={JSON.stringify(charactersDraft, null, 2)}
            onChange={(event) => {
              try {
                setCharactersDraft(JSON.parse(event.target.value));
              } catch {
                setCharactersDraft(charactersDraft);
              }
            }}
          />
          <Button type='primary' style={{ marginTop: 12 }} loading={saveCharactersMutation.isPending} onClick={() => saveCharactersMutation.mutate()}>
            保存角色卡
          </Button>
        </Card>
      );
    }

    if (activeView === 'plotThreads') {
      return (
        <Card title='伏笔池'>
          <Input.TextArea
            rows={28}
            value={JSON.stringify(plotThreadsDraft, null, 2)}
            onChange={(event) => {
              try {
                setPlotThreadsDraft(JSON.parse(event.target.value));
              } catch {
                setPlotThreadsDraft(plotThreadsDraft);
              }
            }}
          />
          <Button type='primary' style={{ marginTop: 12 }} loading={savePlotThreadsMutation.isPending} onClick={() => savePlotThreadsMutation.mutate()}>
            保存伏笔池
          </Button>
        </Card>
      );
    }

    if (activeView === 'chapterGoals') {
      return (
        <Card title='章节目标卡'>
          <Input.TextArea
            rows={28}
            value={JSON.stringify(chapterGoalsDraft, null, 2)}
            onChange={(event) => {
              try {
                setChapterGoalsDraft(JSON.parse(event.target.value));
              } catch {
                setChapterGoalsDraft(chapterGoalsDraft);
              }
            }}
          />
          <Button type='primary' style={{ marginTop: 12 }} loading={saveChapterGoalsMutation.isPending} onClick={() => saveChapterGoalsMutation.mutate()}>
            保存章节目标卡
          </Button>
        </Card>
      );
    }

    if (activeView === 'templates') {
      return (
        <Space direction='vertical' size={16} style={{ width: '100%' }}>
          <Card title='提示词模板管理'>
            <Space direction='vertical' size={16} style={{ width: '100%' }}>
              <Select
                value={selectedTemplateType}
                options={promptTemplateOptions}
                onChange={(value) => setSelectedTemplateType(value)}
              />
              {selectedTemplate ? (
                <Space direction='vertical' size={12} style={{ width: '100%' }}>
                  <Input value={selectedTemplate.name} onChange={(event) => setSelectedTemplateField('name', event.target.value)} placeholder='模板名称' />
                  <Input.TextArea
                    rows={8}
                    value={selectedTemplate.systemPrompt}
                    onChange={(event) => setSelectedTemplateField('systemPrompt', event.target.value)}
                    placeholder='System Prompt'
                  />
                  <Input.TextArea
                    rows={12}
                    value={selectedTemplate.userPrompt}
                    onChange={(event) => setSelectedTemplateField('userPrompt', event.target.value)}
                    placeholder='User Prompt'
                  />
                  <Input
                    value={selectedTemplate.variables.join(', ')}
                    onChange={(event) =>
                      setSelectedTemplateField(
                        'variables',
                        event.target.value
                          .split(',')
                          .map((item) => item.trim())
                          .filter(Boolean)
                      )
                    }
                    placeholder='变量列表，用逗号分隔'
                  />
                  <Space>
                    <Button type='primary' loading={saveTemplatesMutation.isPending} onClick={() => saveTemplatesMutation.mutate()}>
                      保存模板
                    </Button>
                    <Button loading={resetTemplatesMutation.isPending} onClick={() => resetTemplatesMutation.mutate()}>
                      恢复默认
                    </Button>
                  </Space>
                </Space>
              ) : (
                <Text type='secondary'>当前没有可编辑模板。</Text>
              )}
            </Space>
          </Card>
        </Space>
      );
    }

    if (activeView === 'report') {
      return (
        <Card title='报告结果'>
          {reportResult ? (
            <Space direction='vertical' size={12} style={{ width: '100%' }}>
              <Space>
                <Tag color='blue'>{reportResult.type}</Tag>
                <Text>{reportResult.fileName}</Text>
              </Space>
              <Text type='secondary'>{new Date(reportResult.createdAt).toLocaleString()}</Text>
              <Input.TextArea rows={28} value={reportResult.content} readOnly />
            </Space>
          ) : (
            <Text type='secondary'>这里会显示审计、连续性检查或爽点检测结果。</Text>
          )}
        </Card>
      );
    }

    if (activeView === 'export') {
      return (
        <Card title='导出结果'>
          {exportResult ? (
            <Space direction='vertical' size={12} style={{ width: '100%' }}>
              <Text>文件名：{exportResult.fileName}</Text>
              <Input.TextArea rows={28} value={exportResult.content} readOnly />
            </Space>
          ) : (
            <Text type='secondary'>这里会显示导出的本章或全书 Markdown。</Text>
          )}
        </Card>
      );
    }

    if (activeView === 'postwriteSuggestions') {
      return (
        <Card title='写后资料更新建议'>
          <List
            dataSource={postwriteSuggestions}
            locale={{ emptyText: '当前写后建议已处理完成，新的生成/重写/润色后会再次出现。' }}
            renderItem={(item) => {
              const draftValue = postwriteDrafts[item.id] ?? item.suggestedValue;
              const isJsonSuggestion = item.targetRef.endsWith('.json');
              const isApplying = applyPostwriteMutation.isPending;
              const isRejecting = rejectPostwriteMutation.isPending;

              return (
                <List.Item>
                  <Space direction='vertical' style={{ width: '100%' }} size={12}>
                    <Space>
                      <Tag>{item.type}</Tag>
                      <Text>{item.targetRef}</Text>
                    </Space>
                    <Text type='secondary'>{item.reason}</Text>
                    {item.currentValue ? <Alert type='info' showIcon message='当前值' description={<Input.TextArea rows={isJsonSuggestion ? 8 : 4} value={item.currentValue} readOnly />} /> : null}
                    <Alert
                      type='success'
                      showIcon
                      message='建议值'
                      description={
                        <Input.TextArea
                          rows={isJsonSuggestion ? 10 : 6}
                          value={draftValue}
                          onChange={(event) =>
                            setPostwriteDrafts((current) => ({
                              ...current,
                              [item.id]: event.target.value
                            }))
                          }
                        />
                      }
                    />
                    <Space>
                      <Button
                        type='primary'
                        loading={isApplying}
                        onClick={() => applyPostwriteMutation.mutate({ suggestion: item })}
                      >
                        接受
                      </Button>
                      <Button
                        loading={isApplying}
                        onClick={() => applyPostwriteMutation.mutate({ suggestion: item, editedValue: draftValue })}
                      >
                        编辑后接受
                      </Button>
                      <Button
                        danger
                        loading={isRejecting}
                        onClick={() => rejectPostwriteMutation.mutate({ suggestion: item })}
                      >
                        拒绝
                      </Button>
                    </Space>
                  </Space>
                </List.Item>
              );
            }}
          />
        </Card>
      );
    }

    return (
      <Card title={activeView}>
        <Input.TextArea
          rows={28}
          value={markdownDraft[activeView as 'status' | 'world' | 'rules' | 'outline' | 'summary']}
          onChange={(event) =>
            setMarkdownDraft((current) => ({
              ...current,
              [activeView]: event.target.value
            }))
          }
        />
        <Button
          type='primary'
          style={{ marginTop: 12 }}
          loading={saveMarkdownMutation.isPending}
          onClick={() => saveMarkdownMutation.mutate({ name: activeView as 'status' | 'world' | 'rules' | 'outline' | 'summary', content: markdownDraft[activeView as 'status' | 'world' | 'rules' | 'outline' | 'summary'] })}
        >
          保存资料
        </Button>
      </Card>
    );
  };

  return (
    <Layout style={{ minHeight: '100vh', background: '#020617' }}>
      <Sider width={340} theme='light' style={{ padding: 16, borderRight: '1px solid #1f2937', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
          <Space direction='vertical' size={16} style={{ width: '100%', flex: 1, minHeight: 0 }}>
            <div>
              <Title level={4} style={{ marginBottom: 4 }}>AI 指令与工作记录</Title>
              <Text type='secondary'>左栏输入区固定可见，已接入生成、重写、润色、上下文预览、审计、连续性检查、导出与写后建议入口。</Text>
            </div>
            <Space wrap>
              <Button type='primary' onClick={() => previewMutation.mutate({ workflowType: 'generate' })} loading={previewMutation.isPending || generateMutation.isPending}>写下一章</Button>
              <Select
                value={selectedTargetWordsPerChapter}
                style={{ width: 150 }}
                options={targetWordOptions}
                onChange={(value) => setSelectedTargetWordsPerChapter(value)}
                placeholder='预计字数'
              />
              <Button onClick={() => previewMutation.mutate({ workflowType: 'rewrite' })} disabled={!selectedChapterId} loading={previewMutation.isPending || rewriteMutation.isPending}>重写本章</Button>
              <Button onClick={() => previewMutation.mutate({ workflowType: 'audit' })} loading={previewMutation.isPending || auditMutation.isPending}>审计本章</Button>
              <Button onClick={() => previewMutation.mutate({ workflowType: 'continuity-check' })} loading={previewMutation.isPending || continuityMutation.isPending}>检查连续性</Button>
            </Space>
            <Card title='工作记录' size='small' style={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
              <List dataSource={leftLogs} renderItem={(item) => <List.Item>{item}</List.Item>} />
            </Card>
          </Space>
          <div style={{ paddingTop: 12 }}>
            <Input.TextArea value={command} onChange={(event) => setCommand(event.target.value)} rows={4} placeholder='例如：继续写、重写本章、润色本章、审计本章、导出本章、检查一下前后矛盾' />
            <Button type='primary' block style={{ marginTop: 8 }} onClick={handleCommand} loading={executeCommandMutation.isPending}>执行命令</Button>
          </div>
        </div>
      </Sider>

      <Content style={{ padding: 16 }}>
        <Card style={{ minHeight: 'calc(100vh - 32px)' }}>
          <Space direction='vertical' size={16} style={{ width: '100%' }}>
            <Space style={{ width: '100%', justifyContent: 'space-between' }}>
              <div>
                <Title level={3} style={{ margin: 0 }}>{workbenchQuery.data?.meta.title || '主工作区'}</Title>
                <Paragraph type='secondary' style={{ margin: 0 }}>{currentChapter ? `当前章节：${currentChapter.chapter.title}` : '当前还没有章节，先通过右侧或左侧创建一章。'}</Paragraph>
              </div>
              <Space>
                <Segmented
                  value={activeView}
                  onChange={(value) => setActiveView(value as typeof activeView)}
                  options={[
                    { label: '正文', value: 'chapter' },
                    { label: '角色卡', value: 'characters' },
                    { label: '伏笔池', value: 'plotThreads' },
                    { label: '状态卡', value: 'status' },
                    { label: '世界观', value: 'world' },
                    { label: '规则', value: 'rules' },
                    { label: '卷纲', value: 'outline' },
                    { label: 'Summary', value: 'summary' },
                    { label: '目标卡', value: 'chapterGoals' },
                    { label: '模板', value: 'templates' },
                    { label: '报告', value: 'report' },
                    { label: '导出', value: 'export' },
                    { label: '写后建议', value: 'postwriteSuggestions' }
                  ]}
                />
                <Button onClick={() => navigate(`/books/${bookId}/dashboard`)}>项目总控台</Button>
                <Button onClick={() => navigate('/')}>书架</Button>
              </Space>
            </Space>
            {renderCenter()}
          </Space>
        </Card>
      </Content>

      <Sider width={360} theme='light' style={{ padding: 16, borderLeft: '1px solid #1f2937', overflow: 'auto' }}>
        <Tabs
          defaultActiveKey='chapters'
          items={[
            {
              key: 'chapters',
              label: '章节与流程',
              children: (
                <Space direction='vertical' style={{ width: '100%' }}>
                  <Card
                    title='工作流进度卡'
                    size='small'
                    extra={
                      <Space size={8}>
                        {activeWorkflowRun?.status === 'running' ? (
                          <Button
                            danger
                            size='small'
                            loading={cancelWorkflowMutation.isPending}
                            onClick={() => cancelWorkflowMutation.mutate(activeWorkflowRun.id)}
                          >
                            终止当前工作流
                          </Button>
                        ) : null}
                        <Button type='link' size='small' onClick={() => setIsWorkflowCardCollapsed((current) => !current)}>
                          {isWorkflowCardCollapsed ? '展开' : '折叠'}
                        </Button>
                      </Space>
                    }
                  >
                    {activeWorkflowRun ? (
                      <Space direction='vertical' style={{ width: '100%' }}>
                        <Text>{`${activeWorkflowRun.status === 'running' ? '当前工作流' : '最近工作流'}：${activeWorkflowRun.type} · ${activeWorkflowRun.status}`}</Text>
                        <Text type='secondary'>{`开始时间：${new Date(activeWorkflowRun.startedAt).toLocaleString()}`}</Text>
                        {isWorkflowCardCollapsed ? (
                          <Text type='secondary'>{`步骤数：${activeWorkflowRun.steps.length}，展开后可查看实时步骤详情。`}</Text>
                        ) : (
                          <List
                            size='small'
                            dataSource={activeWorkflowRun.steps}
                            renderItem={(step, index) => (
                              <List.Item>
                                <List.Item.Meta
                                  title={`${index + 1}. ${step.label}`}
                                  description={`${step.status}${step.message ? ` · ${step.message}` : ''}`}
                                />
                              </List.Item>
                            )}
                          />
                        )}
                      </Space>
                    ) : isWorkflowAwaitingConfirmation ? (
                      <Space direction='vertical' style={{ width: '100%' }}>
                        <Text>当前动作还在预览确认阶段。</Text>
                        <Text type='secondary'>确认后才会真正启动工作流，并在这里显示实时进度。</Text>
                      </Space>
                    ) : (
                      <Space direction='vertical' style={{ width: '100%' }}>
                        <Text>当前还没有工作流记录。</Text>
                        <Text type='secondary'>接入模型后点击“写下一章”，这里会显示预检、上下文、模型调用、保存章节等真实步骤。</Text>
                      </Space>
                    )}
                  </Card>
                  <Card title='章节列表' size='small'>
                    <List
                      dataSource={workbenchQuery.data?.chapters ?? []}
                      locale={{ emptyText: '暂无章节，点击“写下一章”后会自动新增并选中。' }}
                      renderItem={(item) => (
                        <List.Item
                          style={{ cursor: 'pointer', background: item.id === selectedChapterId ? '#e0e7ff' : undefined, borderRadius: 8, paddingInline: 12 }}
                          onClick={() => {
                            setSelectedChapterId(item.id);
                            setActiveView('chapter');
                          }}
                        >
                          <List.Item.Meta title={`第 ${item.number} 章 · ${item.title}`} description={`${item.wordCount} 字`} />
                        </List.Item>
                      )}
                    />
                    <Button type='dashed' block onClick={() => createChapterMutation.mutate()} loading={createChapterMutation.isPending}>
                      新建空章节
                    </Button>
                  </Card>
                </Space>
              )
            },
            {
              key: 'cards',
              label: '资料卡',
              children: (
                <Space direction='vertical' style={{ width: '100%' }}>
                  <Button block onClick={() => setActiveView('characters')}>角色卡</Button>
                  <Button block onClick={() => setActiveView('status')}>状态卡</Button>
                  <Button block onClick={() => setActiveView('plotThreads')}>伏笔池</Button>
                  <Button block onClick={() => setActiveView('world')}>世界观</Button>
                  <Button block onClick={() => setActiveView('rules')}>规则</Button>
                  <Button block onClick={() => setActiveView('outline')}>卷纲</Button>
                  <Button block onClick={() => setActiveView('summary')}>Summary</Button>
                </Space>
              )
            },
            {
              key: 'tools',
              label: '工具',
              children: (
                <Space direction='vertical' style={{ width: '100%' }}>
                  <Button block onClick={() => setModelDrawerOpen(true)}>模型管理</Button>
                  <Button block onClick={() => setActiveView('templates')}>提示词模板</Button>
                  <Button block onClick={() => setActiveView('chapterGoals')}>章节目标卡</Button>
                  <Button block onClick={() => previewMutation.mutate({ workflowType: 'generate' })} loading={previewMutation.isPending}>上下文预览</Button>
                  <Button block onClick={() => setVersionModalOpen(true)} disabled={!selectedChapterId}>版本历史</Button>
                  <Button block onClick={() => setImportDrawerOpen(true)}>导入设定</Button>
                  <Button block onClick={() => previewMutation.mutate({ workflowType: 'rewrite' })} disabled={!selectedChapterId} loading={previewMutation.isPending || rewriteMutation.isPending}>重写本章</Button>
                  <Button block onClick={() => previewMutation.mutate({ workflowType: 'polish' })} disabled={!selectedChapterId} loading={previewMutation.isPending || polishMutation.isPending}>润色本章</Button>
                  <Button block onClick={() => exportChapterMutation.mutate()} disabled={!selectedChapterId} loading={exportChapterMutation.isPending}>导出本章</Button>
                  <Button block onClick={() => exportBookMutation.mutate()} loading={exportBookMutation.isPending}>导出全书</Button>
                  <Button block onClick={() => previewMutation.mutate({ workflowType: 'audit' })} loading={previewMutation.isPending || auditMutation.isPending}>审计本章</Button>
                  <Button block onClick={() => previewMutation.mutate({ workflowType: 'continuity-check' })} loading={previewMutation.isPending || continuityMutation.isPending}>连续性检查</Button>
                  <Button block onClick={() => previewMutation.mutate({ workflowType: 'hype-check' })} loading={previewMutation.isPending || hypeMutation.isPending}>爽点 / 期待点检测</Button>
                  <Button block onClick={() => postwriteMutation.mutate()} loading={postwriteMutation.isPending}>写后资料更新建议</Button>
                </Space>
              )
            }
          ]}
        />
      </Sider>

      <Drawer
        title='导入设定和大纲'
        open={importDrawerOpen}
        onClose={() => setImportDrawerOpen(false)}
        width={760}
      >
        <Space direction='vertical' size={16} style={{ width: '100%' }}>
          <Card title='导入路径' size='small'>
            <Space direction='vertical' size={12} style={{ width: '100%' }}>
              <Input
                value={importSourcePath}
                onChange={(event) => setImportSourcePath(event.target.value)}
                placeholder='输入单个 .md 文件路径或 Markdown 文件夹路径'
              />
              <Button type='primary' onClick={() => previewImportMutation.mutate()} loading={previewImportMutation.isPending}>
                生成导入预览
              </Button>
            </Space>
          </Card>

          <Card title='导入预览' size='small'>
            <List
              dataSource={importPreviewItems}
              locale={{ emptyText: '先输入导入路径，再生成预览。' }}
              renderItem={(item) => (
                <List.Item>
                  <Space direction='vertical' size={12} style={{ width: '100%' }}>
                    <Space>
                      <Tag color={item.confidence === 'high' ? 'green' : item.confidence === 'medium' ? 'gold' : 'default'}>
                        {item.confidence}
                      </Tag>
                      <Text strong>{item.fileName}</Text>
                      <Text type='secondary'>{item.sourcePath}</Text>
                    </Space>
                    <Select
                      value={importTargetDrafts[item.id]}
                      placeholder='选择导入目标'
                      options={[
                        { label: '角色卡', value: 'characters' },
                        { label: '伏笔池', value: 'plotThreads' },
                        { label: '状态卡', value: 'status' },
                        { label: '世界观', value: 'world' },
                        { label: '规则', value: 'rules' },
                        { label: '卷纲', value: 'outline' },
                        { label: 'Summary', value: 'summary' }
                      ]}
                      onChange={(value) =>
                        setImportTargetDrafts((current) => ({
                          ...current,
                          [item.id]: value
                        }))
                      }
                    />
                    <Input.TextArea
                      rows={8}
                      value={importContentDrafts[item.id] ?? item.content}
                      onChange={(event) =>
                        setImportContentDrafts((current) => ({
                          ...current,
                          [item.id]: event.target.value
                        }))
                      }
                    />
                    <Text type='secondary'>识别结果：{item.detectedType} · 预览：{item.preview || '空内容'}</Text>
                  </Space>
                </List.Item>
              )}
            />
            <Button
              type='primary'
              style={{ marginTop: 12 }}
              disabled={!importPreviewItems.length || importPreviewItems.some((item) => !importTargetDrafts[item.id])}
              loading={applyImportMutation.isPending}
              onClick={() => applyImportMutation.mutate()}
            >
              确认写入本地资料
            </Button>
          </Card>
        </Space>
      </Drawer>

      <Drawer
        title='模型管理'
        open={modelDrawerOpen}
        onClose={() => setModelDrawerOpen(false)}
        width={560}
      >
        <Space direction='vertical' size={16} style={{ width: '100%' }}>
          <Card title='新增模型配置' size='small'>
            <Form
              form={providerForm}
              layout='vertical'
              onValuesChange={(changedValues) => {
                if ('name' in changedValues || 'apiBase' in changedValues || 'apiKey' in changedValues) {
                  setProbedProviderDraft(null);
                }
              }}
              onFinish={(values) => createProviderMutation.mutate(values)}
            >
              <Form.Item name='name' label='配置名称' rules={[{ required: true, message: '请输入配置名称' }]}>
                <Input placeholder='例如：OpenAI 兼容本地网关' />
              </Form.Item>
              <Form.Item name='apiBase' label='API Base URL' rules={[{ required: true, message: '请输入 API Base URL' }]}>
                <Input placeholder='例如：http://127.0.0.1:8000 或 http://127.0.0.1:8000/v1' />
              </Form.Item>
              <Form.Item name='apiKey' label='API Key' rules={[{ required: true, message: '请输入 API Key' }]}>
                <Input.Password placeholder='Bearer Key' />
              </Form.Item>
              <Space>
                <Button
                  onClick={() => {
                    const values = providerForm.getFieldsValue();
                    probeMutation.mutate({ apiBase: values.apiBase, apiKey: values.apiKey });
                  }}
                  loading={probeMutation.isPending}
                >
                  探测模型
                </Button>
                <Button type='primary' htmlType='submit' loading={createProviderMutation.isPending}>
                  保存配置
                </Button>
              </Space>
            </Form>
          </Card>

          <Card title='已有模型配置' size='small'>
            <List
              dataSource={providersQuery.data ?? []}
              locale={{ emptyText: '还没有模型配置，先新增一个。' }}
              renderItem={(provider) => {
                const defaultModel = defaultModelQuery.data;
                return (
                  <List.Item>
                    <Space direction='vertical' style={{ width: '100%' }}>
                      <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                        <div>
                          <Text strong>{provider.name}</Text>
                          <div>
                            <Text type='secondary'>{provider.apiBase}</Text>
                          </div>
                        </div>
                        <Button onClick={() => refreshProviderMutation.mutate(provider.id)} loading={refreshProviderMutation.isPending}>
                          刷新模型列表
                        </Button>
                      </Space>
                      <Select
                        placeholder='选择当前模型'
                        value={provider.selectedModel}
                        options={provider.detectedModels.map((modelId) => ({ label: modelId, value: modelId }))}
                        onChange={(modelId) => selectModelMutation.mutate({ providerId: provider.id, modelId })}
                      />
                      <Button
                        type={defaultModel?.providerId === provider.id ? 'primary' : 'default'}
                        onClick={() =>
                          provider.selectedModel &&
                          setDefaultModelMutation.mutate({ providerId: provider.id, modelId: provider.selectedModel })
                        }
                        disabled={!provider.selectedModel}
                        loading={setDefaultModelMutation.isPending}
                      >
                        {defaultModel?.providerId === provider.id ? `默认模型：${defaultModel.modelId}` : '设为默认模型'}
                      </Button>
                    </Space>
                  </List.Item>
                );
              }}
            />
          </Card>
        </Space>
      </Drawer>

      <Modal
        title={
          pendingWorkflowType === 'rewrite'
            ? '重写本章前的上下文预览'
            : pendingWorkflowType === 'polish'
              ? '润色本章前的上下文预览'
              : pendingWorkflowType === 'audit'
                ? '审计本章前的上下文预览'
                : pendingWorkflowType === 'continuity-check'
                  ? '连续性检查前的上下文预览'
                  : pendingWorkflowType === 'hype-check'
                    ? '爽点 / 期待点检测前的上下文预览'
                    : '生成下一章前的上下文预览'
        }
        open={previewModalOpen}
        onCancel={() => setPreviewModalOpen(false)}
        onOk={() => {
          if (pendingWorkflowType === 'rewrite') {
            rewriteMutation.mutate();
            return;
          }
          if (pendingWorkflowType === 'polish') {
            polishMutation.mutate();
            return;
          }
          if (pendingWorkflowType === 'audit') {
            auditMutation.mutate();
            return;
          }
          if (pendingWorkflowType === 'continuity-check') {
            continuityMutation.mutate();
            return;
          }
          if (pendingWorkflowType === 'hype-check') {
            hypeMutation.mutate();
            return;
          }
          generateMutation.mutate();
        }}
        okText={
          pendingWorkflowType === 'rewrite'
            ? '确认重写'
            : pendingWorkflowType === 'polish'
              ? '确认润色'
              : pendingWorkflowType === 'audit'
                ? '确认审计'
                : pendingWorkflowType === 'continuity-check'
                  ? '确认检查'
                  : pendingWorkflowType === 'hype-check'
                    ? '确认检测'
                    : '确认生成'
        }
        cancelText='取消'
        okButtonProps={{
          disabled: previewBlockers.length > 0,
          loading:
            generateMutation.isPending ||
            rewriteMutation.isPending ||
            polishMutation.isPending ||
            auditMutation.isPending ||
            continuityMutation.isPending ||
            hypeMutation.isPending
        }}
        width={860}
      >
        <Space direction='vertical' size={16} style={{ width: '100%' }}>
          {previewBlockers.length > 0 ? (
            <Card size='small' title='阻塞项'>
              <List dataSource={previewBlockers} renderItem={(item) => <List.Item>{item}</List.Item>} />
              {activeWorkflowRun?.status === 'running' ? (
                <Button
                  danger
                  size='small'
                  loading={cancelWorkflowMutation.isPending}
                  onClick={() => cancelWorkflowMutation.mutate(activeWorkflowRun.id)}
                >
                  终止当前工作流
                </Button>
              ) : null}
            </Card>
          ) : null}

          {previewWarnings.length > 0 ? (
            <Card size='small' title='风险提示'>
              <List dataSource={previewWarnings} renderItem={(item) => <List.Item>{item}</List.Item>} />
            </Card>
          ) : null}

          {contextPreview ? (
            <Space direction='vertical' size={12} style={{ width: '100%' }}>
              <Card size='small' title='本次会读取的核心资料'>
                <Space direction='vertical'>
                  <Text>书籍：{contextPreview.meta.title} / {contextPreview.meta.genre}</Text>
                  <Text>本次目标字数：{contextPreview.effectiveTargetWordsPerChapter} 字</Text>
                  <Text>书籍默认：{contextPreview.meta.targetWordsPerChapter} 字</Text>
                  <Text>当前章：{contextPreview.currentChapter ? `${contextPreview.currentChapter.title} (${contextPreview.currentChapter.wordCount} 字)` : '无'}</Text>
                  <Text>上一章：{contextPreview.previousChapter ? `${contextPreview.previousChapter.title} (${contextPreview.previousChapter.wordCount} 字)` : '无'}</Text>
                  <Text>最近章节：{contextPreview.recentChapters.map((item) => item.title).join('、') || '无'}</Text>
                  <Text>主要角色数：{contextPreview.characterCount}</Text>
                  <Text>未解决伏笔：{contextPreview.unresolvedPlotThreads}</Text>
                  <Text>提示词模板：{contextPreview.templateName}</Text>
                  <Text>模型：{contextPreview.model ? `${contextPreview.model.providerName} / ${contextPreview.model.modelId}` : '未配置'}</Text>
                </Space>
              </Card>
              <Card size='small' title='章节目标卡'>
                {contextPreview.chapterGoal ? (
                  <Space direction='vertical'>
                    <Text>标题：{contextPreview.chapterGoal.title || '未命名目标卡'}</Text>
                    <Text>剧情目标：{contextPreview.chapterGoal.plotGoal || '未填写'}</Text>
                    <Text>情绪目标：{contextPreview.chapterGoal.emotionGoal || '未填写'}</Text>
                    <Text>冲突目标：{contextPreview.chapterGoal.conflictGoal || '未填写'}</Text>
                    <Text>结尾期待点：{contextPreview.chapterGoal.endingHook || '未填写'}</Text>
                  </Space>
                ) : (
                  <Text type='secondary'>当前还没有可用章节目标卡，建议先补充后再生成。</Text>
                )}
              </Card>
              <Card size='small' title='设定摘要'>
                <Space direction='vertical'>
                  <Text>状态卡摘要：{contextPreview.statusSummary || '空'}</Text>
                  <Text>世界观摘要：{contextPreview.worldSummary || '空'}</Text>
                  <Text>规则摘要：{contextPreview.rulesSummary || '空'}</Text>
                  <Text>卷纲摘要：{contextPreview.outlineSummary || '空'}</Text>
                  <Text>Summary 摘要：{contextPreview.summarySummary || '空'}</Text>
                </Space>
              </Card>
            </Space>
          ) : (
            <Text type='secondary'>当前没有可展示的上下文预览。</Text>
          )}
        </Space>
      </Modal>

      <Modal
        title='章节版本历史'
        open={versionModalOpen}
        onCancel={() => setVersionModalOpen(false)}
        footer={null}
        width={1100}
      >
        <Layout style={{ background: 'transparent' }}>
          <Sider width={320} theme='light' style={{ background: 'transparent', paddingRight: 16 }}>
            <List
              loading={chapterVersionsQuery.isLoading}
              dataSource={chapterVersionsQuery.data ?? []}
              locale={{ emptyText: '当前章节还没有版本记录。' }}
              renderItem={(item) => (
                <List.Item
                  style={{
                    cursor: 'pointer',
                    background: item.versionId === selectedVersionId ? '#e0e7ff' : undefined,
                    borderRadius: 8,
                    paddingInline: 12
                  }}
                  onClick={() => setSelectedVersionId(item.versionId)}
                >
                  <List.Item.Meta
                    title={`${item.versionId} · ${item.source}`}
                    description={`${new Date(item.createdAt).toLocaleString()}${item.modelId ? ` · ${item.modelId}` : ''}${item.note ? ` · ${item.note}` : ''}`}
                  />
                </List.Item>
              )}
            />
          </Sider>
          <Content>
            {chapterVersionDetailQuery.isLoading ? (
              <Spin />
            ) : versionDetail ? (
              <Space direction='vertical' size={16} style={{ width: '100%' }}>
                <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                  <div>
                    <Text strong>{versionDetail.meta.versionId}</Text>
                    <div>
                      <Text type='secondary'>{versionDetail.meta.note || '无备注'}</Text>
                    </div>
                  </div>
                  <Button type='primary' loading={restoreVersionMutation.isPending} onClick={() => restoreVersionMutation.mutate(versionDetail.meta.versionId)}>
                    恢复为当前版本
                  </Button>
                </Space>
                <Card size='small' title='版本差异对比'>
                  <Space direction='vertical' size={12} style={{ width: '100%' }}>
                    <Text type='secondary'>左侧是历史版本，右侧是当前正文。高亮表示新增、删除或修改。</Text>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: 12,
                        maxHeight: 520,
                        overflow: 'auto',
                        border: '1px solid #e5e7eb',
                        borderRadius: 8,
                        padding: 12,
                        background: '#fafafa'
                      }}
                    >
                      <div style={{ fontWeight: 600 }}>历史版本</div>
                      <div style={{ fontWeight: 600 }}>当前正文</div>
                      {versionDiffLines.map((line, index) => {
                        const leftBackground =
                          line.type === 'removed' ? '#fff1f0' : line.type === 'changed' ? '#fff7e6' : 'transparent';
                        const rightBackground =
                          line.type === 'added' ? '#f6ffed' : line.type === 'changed' ? '#fff7e6' : 'transparent';

                        return (
                          <>
                            <div
                              key={`${line.key}-left`}
                              style={{
                                background: leftBackground,
                                whiteSpace: 'pre-wrap',
                                fontFamily: 'monospace',
                                padding: '4px 8px',
                                borderRadius: 4,
                                minHeight: 28
                              }}
                            >
                              <Text type='secondary' style={{ marginRight: 8 }}>{index + 1}</Text>
                              {line.left || ' '}
                            </div>
                            <div
                              key={`${line.key}-right`}
                              style={{
                                background: rightBackground,
                                whiteSpace: 'pre-wrap',
                                fontFamily: 'monospace',
                                padding: '4px 8px',
                                borderRadius: 4,
                                minHeight: 28
                              }}
                            >
                              <Text type='secondary' style={{ marginRight: 8 }}>{index + 1}</Text>
                              {line.right || ' '}
                            </div>
                          </>
                        );
                      })}
                    </div>
                  </Space>
                </Card>
              </Space>
            ) : (
              <Text type='secondary'>选择左侧版本后，这里会显示版本内容与当前正文对比。</Text>
            )}
          </Content>
        </Layout>
      </Modal>
    </Layout>
  );
};
