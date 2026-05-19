import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Card, Drawer, Form, Input, Layout, List, Modal, Popconfirm, Select, Segmented, Space, Spin, Tabs, Tag, Typography } from 'antd';
import { useNavigate, useParams } from 'react-router-dom';
import { applyImport, applyPostwriteSuggestion, createChapter, cancelWorkflowRun, deleteChapter, executeWorkbenchCommand, exportBook, exportChapter, generateNextChapter, getChapter, getAuditPreview, getChapterVersionDetail, getChapterVersions, getContinuityPreview, getGeneratePreview, getHypePreview, getPolishPreview, getPostwriteSuggestions, getRewritePreview, getWorkbench, listPromptTemplates, polishChapter, previewImport, rejectPostwriteSuggestion, resetPromptTemplates, restoreChapterVersion, rewriteChapter, runAuditReport, runContinuityCheck, runHypeCheck, saveChapter, subscribeWorkbenchEvents, saveChapterGoals, saveCharacters, saveMarkdownCard, savePlotThreads, savePromptTemplates } from '../../api/workbench';
import { createProvider, getDefaultModel, listProviders, probeProvider, refreshProvider, selectProviderModel, setDefaultModel } from '../../api/models';
import { useWorkbenchStore } from '../../stores/workbench.store';
const { Sider, Content } = Layout;
const { Title, Text, Paragraph } = Typography;
const promptTemplateOptions = [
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
const isAbortError = (error) => error instanceof Error && error.name === 'AbortError';
const buildDiffLines = (currentValue, compareValue) => {
    const currentLines = currentValue.split(/\r?\n/);
    const compareLines = compareValue.split(/\r?\n/);
    const max = Math.max(currentLines.length, compareLines.length);
    return Array.from({ length: max }, (_, index) => {
        const currentLine = currentLines[index] ?? '';
        const compareLine = compareLines[index] ?? '';
        if (currentLine === compareLine) {
            return { type: 'same', left: compareLine, right: currentLine, key: `line-${index}` };
        }
        if (!compareLine && currentLine) {
            return { type: 'added', left: '', right: currentLine, key: `line-${index}` };
        }
        if (compareLine && !currentLine) {
            return { type: 'removed', left: compareLine, right: '', key: `line-${index}` };
        }
        return { type: 'changed', left: compareLine, right: currentLine, key: `line-${index}` };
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
    const [importPreviewItems, setImportPreviewItems] = useState([]);
    const [importTargetDrafts, setImportTargetDrafts] = useState({});
    const [importContentDrafts, setImportContentDrafts] = useState({});
    const [versionModalOpen, setVersionModalOpen] = useState(false);
    const [previewModalOpen, setPreviewModalOpen] = useState(false);
    const [contextPreview, setContextPreview] = useState(null);
    const [previewWarnings, setPreviewWarnings] = useState([]);
    const [previewBlockers, setPreviewBlockers] = useState([]);
    const [pendingWorkflowType, setPendingWorkflowType] = useState('generate');
    const [selectedTargetWordsPerChapter, setSelectedTargetWordsPerChapter] = useState();
    const [providerForm] = Form.useForm();
    const [markdownDraft, setMarkdownDraft] = useState({
        status: '',
        world: '',
        rules: '',
        outline: '',
        summary: ''
    });
    const [charactersDraft, setCharactersDraft] = useState([]);
    const [plotThreadsDraft, setPlotThreadsDraft] = useState([]);
    const [chapterGoalsDraft, setChapterGoalsDraft] = useState([]);
    const [templatesDraft, setTemplatesDraft] = useState([]);
    const [selectedTemplateType, setSelectedTemplateType] = useState('chapter_generate');
    const [reportResult, setReportResult] = useState(null);
    const [exportResult, setExportResult] = useState(null);
    const [postwriteSuggestions, setPostwriteSuggestions] = useState([]);
    const [postwriteDrafts, setPostwriteDrafts] = useState({});
    const [selectedVersionId, setSelectedVersionId] = useState(null);
    const [versionDetail, setVersionDetail] = useState(null);
    const [probedProviderDraft, setProbedProviderDraft] = useState(null);
    const [isWorkflowCardCollapsed, setIsWorkflowCardCollapsed] = useState(false);
    const activeWorkflowRequestRef = useRef(null);
    const workbenchQuery = useQuery({
        queryKey: ['workbench', bookId],
        queryFn: () => getWorkbench(bookId),
        enabled: Boolean(bookId)
    });
    const currentChapterQuery = useQuery({
        queryKey: ['chapter', bookId, selectedChapterId],
        queryFn: () => getChapter(bookId, selectedChapterId),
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
        queryFn: () => getChapterVersions(bookId, selectedChapterId),
        enabled: Boolean(bookId && selectedChapterId && versionModalOpen)
    });
    const chapterVersionDetailQuery = useQuery({
        queryKey: ['chapter-version-detail', bookId, selectedChapterId, selectedVersionId],
        queryFn: () => getChapterVersionDetail(bookId, selectedChapterId, selectedVersionId),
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
        const source = subscribeWorkbenchEvents(bookId, (event) => {
            queryClient.setQueryData(['workbench', bookId], (current) => {
                if (!current) {
                    return current;
                }
                const nextRuns = [...current.workflowRuns];
                const existingIndex = nextRuns.findIndex((item) => item.id === event.run.id);
                if (existingIndex === -1) {
                    nextRuns.unshift(event.run);
                }
                else {
                    nextRuns[existingIndex] = event.run;
                }
                nextRuns.sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
                return {
                    ...current,
                    currentChapterId: event.run.status === 'completed' && event.run.type === 'generate' && event.run.chapterId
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
        mutationFn: (payload) => saveChapter(bookId, payload.chapterId, payload),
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
            setSelectedChapterId(chapter.id);
            await queryClient.invalidateQueries({ queryKey: ['workbench', bookId] });
        }
    });
    const saveMarkdownMutation = useMutation({
        mutationFn: ({ name, content }) => saveMarkdownCard(bookId, name, content),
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
        mutationFn: ({ workflowType }) => {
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
    const applyExecutedCommand = async (result) => {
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
        mutationFn: (rawCommand) => executeWorkbenchCommand(bookId, {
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
        mutationFn: (runId) => cancelWorkflowRun(bookId, runId),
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
            return generateNextChapter(bookId, {
                userCommand: command || '写下一章',
                requestedTitle: chapterTitle || undefined,
                requestedTargetWords: selectedTargetWordsPerChapter
            }, { signal: controller.signal });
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
        mutationFn: ({ suggestion, editedValue }) => applyPostwriteSuggestion(bookId, {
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
        mutationFn: ({ suggestion }) => rejectPostwriteSuggestion(bookId, {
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
            setImportTargetDrafts(Object.fromEntries(result.items
                .filter((item) => item.detectedType !== 'unknown')
                .map((item) => [item.id, item.detectedType])));
            setImportContentDrafts(Object.fromEntries(result.items.map((item) => [item.id, item.content])));
            message.success(`已生成 ${result.items.length} 条导入预览`);
        },
        onError: (error) => {
            message.error(error instanceof Error ? error.message : '导入预览失败');
        }
    });
    const applyImportMutation = useMutation({
        mutationFn: () => applyImport(bookId, {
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
                .filter(Boolean)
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
        mutationFn: () => exportChapter(bookId, selectedChapterId),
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
        mutationFn: (versionId) => restoreChapterVersion(bookId, selectedChapterId, versionId),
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
        mutationFn: () => deleteChapter(bookId, selectedChapterId),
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
            queryClient.setQueryData(['model-providers'], (current) => {
                const nextProvider = probedProviderDraft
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
            queryClient.setQueryData(['model-providers'], (current) => current?.map((item) => (item.id === provider.id ? provider : item)) ?? [provider]);
            message.success('模型列表已更新');
            await queryClient.invalidateQueries({ queryKey: ['model-providers'] });
        },
        onError: (error) => {
            message.error(error instanceof Error ? error.message : '模型探测失败');
        }
    });
    const selectModelMutation = useMutation({
        mutationFn: ({ providerId, modelId }) => selectProviderModel(providerId, modelId),
        onSuccess: async (provider) => {
            queryClient.setQueryData(['model-providers'], (current) => current?.map((item) => (item.id === provider.id ? provider : item)) ?? [provider]);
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
        const sortedRuns = [...workflowRuns].sort((left, right) => new Date(right.startedAt).getTime() - new Date(left.startedAt).getTime());
        return sortedRuns.find((run) => run.status === 'running') ?? sortedRuns[0];
    }, [workflowRuns]);
    const isWorkflowAwaitingConfirmation = previewModalOpen && !workflowRuns.some((run) => run.status === 'running');
    const selectedTemplate = templatesDraft.find((item) => item.taskType === selectedTemplateType);
    const versionDiffLines = useMemo(() => (versionDetail ? buildDiffLines(chapterContent, versionDetail.content) : []), [chapterContent, versionDetail]);
    const setSelectedTemplateField = (field, value) => {
        setTemplatesDraft((current) => current.map((item) => (item.taskType === selectedTemplateType ? { ...item, [field]: value } : item)));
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
    const handlePostwriteResult = (postwrite) => {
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
            return _jsx(Spin, { size: 'large' });
        }
        if (activeView === 'chapter') {
            return (_jsxs(Space, { direction: 'vertical', size: 16, style: { width: '100%' }, children: [_jsx(Input, { value: chapterTitle, onChange: (event) => setChapterTitle(event.target.value), placeholder: '\u7AE0\u8282\u6807\u9898' }), _jsx(Input.TextArea, { value: chapterContent, onChange: (event) => setChapterContent(event.target.value), rows: 28, placeholder: '\u8FD9\u91CC\u663E\u793A\u5F53\u524D\u7AE0\u8282\u6B63\u6587\u3002\u751F\u6210\u540E\u4F1A\u76F4\u63A5\u51FA\u73B0\u5185\u5BB9\u3002' }), _jsxs(Space, { children: [_jsx(Button, { type: 'primary', disabled: !selectedChapterId, loading: saveChapterMutation.isPending, onClick: () => selectedChapterId && saveChapterMutation.mutate({ chapterId: selectedChapterId, title: chapterTitle, content: chapterContent }), children: "\u4FDD\u5B58\u672C\u7AE0" }), _jsx(Button, { onClick: () => createChapterMutation.mutate(), loading: createChapterMutation.isPending, children: "\u65B0\u5EFA\u7AE0\u8282" }), _jsx(Popconfirm, { title: '\u786E\u8BA4\u5220\u9664\u5F53\u524D\u7AE0\u8282\uFF1F', description: '\u5220\u9664\u540E\u4F1A\u79FB\u9664\u7AE0\u8282\u6B63\u6587\u548C\u8BE5\u7AE0\u8282\u7684\u7248\u672C\u76EE\u5F55\uFF0C\u6B64\u64CD\u4F5C\u4E0D\u53EF\u64A4\u9500\u3002', okText: '\u786E\u8BA4\u5220\u9664', cancelText: '\u53D6\u6D88', okButtonProps: { danger: true, loading: deleteChapterMutation.isPending }, onConfirm: () => deleteChapterMutation.mutate(), disabled: !selectedChapterId, children: _jsx(Button, { danger: true, disabled: !selectedChapterId, loading: deleteChapterMutation.isPending, children: "\u5220\u9664\u672C\u7AE0" }) })] })] }));
        }
        if (activeView === 'characters') {
            return (_jsxs(Card, { title: '\u89D2\u8272\u5361', children: [_jsx(Input.TextArea, { rows: 28, value: JSON.stringify(charactersDraft, null, 2), onChange: (event) => {
                            try {
                                setCharactersDraft(JSON.parse(event.target.value));
                            }
                            catch {
                                setCharactersDraft(charactersDraft);
                            }
                        } }), _jsx(Button, { type: 'primary', style: { marginTop: 12 }, loading: saveCharactersMutation.isPending, onClick: () => saveCharactersMutation.mutate(), children: "\u4FDD\u5B58\u89D2\u8272\u5361" })] }));
        }
        if (activeView === 'plotThreads') {
            return (_jsxs(Card, { title: '\u4F0F\u7B14\u6C60', children: [_jsx(Input.TextArea, { rows: 28, value: JSON.stringify(plotThreadsDraft, null, 2), onChange: (event) => {
                            try {
                                setPlotThreadsDraft(JSON.parse(event.target.value));
                            }
                            catch {
                                setPlotThreadsDraft(plotThreadsDraft);
                            }
                        } }), _jsx(Button, { type: 'primary', style: { marginTop: 12 }, loading: savePlotThreadsMutation.isPending, onClick: () => savePlotThreadsMutation.mutate(), children: "\u4FDD\u5B58\u4F0F\u7B14\u6C60" })] }));
        }
        if (activeView === 'chapterGoals') {
            return (_jsxs(Card, { title: '\u7AE0\u8282\u76EE\u6807\u5361', children: [_jsx(Input.TextArea, { rows: 28, value: JSON.stringify(chapterGoalsDraft, null, 2), onChange: (event) => {
                            try {
                                setChapterGoalsDraft(JSON.parse(event.target.value));
                            }
                            catch {
                                setChapterGoalsDraft(chapterGoalsDraft);
                            }
                        } }), _jsx(Button, { type: 'primary', style: { marginTop: 12 }, loading: saveChapterGoalsMutation.isPending, onClick: () => saveChapterGoalsMutation.mutate(), children: "\u4FDD\u5B58\u7AE0\u8282\u76EE\u6807\u5361" })] }));
        }
        if (activeView === 'templates') {
            return (_jsx(Space, { direction: 'vertical', size: 16, style: { width: '100%' }, children: _jsx(Card, { title: '\u63D0\u793A\u8BCD\u6A21\u677F\u7BA1\u7406', children: _jsxs(Space, { direction: 'vertical', size: 16, style: { width: '100%' }, children: [_jsx(Select, { value: selectedTemplateType, options: promptTemplateOptions, onChange: (value) => setSelectedTemplateType(value) }), selectedTemplate ? (_jsxs(Space, { direction: 'vertical', size: 12, style: { width: '100%' }, children: [_jsx(Input, { value: selectedTemplate.name, onChange: (event) => setSelectedTemplateField('name', event.target.value), placeholder: '\u6A21\u677F\u540D\u79F0' }), _jsx(Input.TextArea, { rows: 8, value: selectedTemplate.systemPrompt, onChange: (event) => setSelectedTemplateField('systemPrompt', event.target.value), placeholder: 'System Prompt' }), _jsx(Input.TextArea, { rows: 12, value: selectedTemplate.userPrompt, onChange: (event) => setSelectedTemplateField('userPrompt', event.target.value), placeholder: 'User Prompt' }), _jsx(Input, { value: selectedTemplate.variables.join(', '), onChange: (event) => setSelectedTemplateField('variables', event.target.value
                                            .split(',')
                                            .map((item) => item.trim())
                                            .filter(Boolean)), placeholder: '\u53D8\u91CF\u5217\u8868\uFF0C\u7528\u9017\u53F7\u5206\u9694' }), _jsxs(Space, { children: [_jsx(Button, { type: 'primary', loading: saveTemplatesMutation.isPending, onClick: () => saveTemplatesMutation.mutate(), children: "\u4FDD\u5B58\u6A21\u677F" }), _jsx(Button, { loading: resetTemplatesMutation.isPending, onClick: () => resetTemplatesMutation.mutate(), children: "\u6062\u590D\u9ED8\u8BA4" })] })] })) : (_jsx(Text, { type: 'secondary', children: "\u5F53\u524D\u6CA1\u6709\u53EF\u7F16\u8F91\u6A21\u677F\u3002" }))] }) }) }));
        }
        if (activeView === 'report') {
            return (_jsx(Card, { title: '\u62A5\u544A\u7ED3\u679C', children: reportResult ? (_jsxs(Space, { direction: 'vertical', size: 12, style: { width: '100%' }, children: [_jsxs(Space, { children: [_jsx(Tag, { color: 'blue', children: reportResult.type }), _jsx(Text, { children: reportResult.fileName })] }), _jsx(Text, { type: 'secondary', children: new Date(reportResult.createdAt).toLocaleString() }), _jsx(Input.TextArea, { rows: 28, value: reportResult.content, readOnly: true })] })) : (_jsx(Text, { type: 'secondary', children: "\u8FD9\u91CC\u4F1A\u663E\u793A\u5BA1\u8BA1\u3001\u8FDE\u7EED\u6027\u68C0\u67E5\u6216\u723D\u70B9\u68C0\u6D4B\u7ED3\u679C\u3002" })) }));
        }
        if (activeView === 'export') {
            return (_jsx(Card, { title: '\u5BFC\u51FA\u7ED3\u679C', children: exportResult ? (_jsxs(Space, { direction: 'vertical', size: 12, style: { width: '100%' }, children: [_jsxs(Text, { children: ["\u6587\u4EF6\u540D\uFF1A", exportResult.fileName] }), _jsx(Input.TextArea, { rows: 28, value: exportResult.content, readOnly: true })] })) : (_jsx(Text, { type: 'secondary', children: "\u8FD9\u91CC\u4F1A\u663E\u793A\u5BFC\u51FA\u7684\u672C\u7AE0\u6216\u5168\u4E66 Markdown\u3002" })) }));
        }
        if (activeView === 'postwriteSuggestions') {
            return (_jsx(Card, { title: '\u5199\u540E\u8D44\u6599\u66F4\u65B0\u5EFA\u8BAE', children: _jsx(List, { dataSource: postwriteSuggestions, locale: { emptyText: '当前写后建议已处理完成，新的生成/重写/润色后会再次出现。' }, renderItem: (item) => {
                        const draftValue = postwriteDrafts[item.id] ?? item.suggestedValue;
                        const isJsonSuggestion = item.targetRef.endsWith('.json');
                        const isApplying = applyPostwriteMutation.isPending;
                        const isRejecting = rejectPostwriteMutation.isPending;
                        return (_jsx(List.Item, { children: _jsxs(Space, { direction: 'vertical', style: { width: '100%' }, size: 12, children: [_jsxs(Space, { children: [_jsx(Tag, { children: item.type }), _jsx(Text, { children: item.targetRef })] }), _jsx(Text, { type: 'secondary', children: item.reason }), item.currentValue ? _jsx(Alert, { type: 'info', showIcon: true, message: '\u5F53\u524D\u503C', description: _jsx(Input.TextArea, { rows: isJsonSuggestion ? 8 : 4, value: item.currentValue, readOnly: true }) }) : null, _jsx(Alert, { type: 'success', showIcon: true, message: '\u5EFA\u8BAE\u503C', description: _jsx(Input.TextArea, { rows: isJsonSuggestion ? 10 : 6, value: draftValue, onChange: (event) => setPostwriteDrafts((current) => ({
                                                ...current,
                                                [item.id]: event.target.value
                                            })) }) }), _jsxs(Space, { children: [_jsx(Button, { type: 'primary', loading: isApplying, onClick: () => applyPostwriteMutation.mutate({ suggestion: item }), children: "\u63A5\u53D7" }), _jsx(Button, { loading: isApplying, onClick: () => applyPostwriteMutation.mutate({ suggestion: item, editedValue: draftValue }), children: "\u7F16\u8F91\u540E\u63A5\u53D7" }), _jsx(Button, { danger: true, loading: isRejecting, onClick: () => rejectPostwriteMutation.mutate({ suggestion: item }), children: "\u62D2\u7EDD" })] })] }) }));
                    } }) }));
        }
        return (_jsxs(Card, { title: activeView, children: [_jsx(Input.TextArea, { rows: 28, value: markdownDraft[activeView], onChange: (event) => setMarkdownDraft((current) => ({
                        ...current,
                        [activeView]: event.target.value
                    })) }), _jsx(Button, { type: 'primary', style: { marginTop: 12 }, loading: saveMarkdownMutation.isPending, onClick: () => saveMarkdownMutation.mutate({ name: activeView, content: markdownDraft[activeView] }), children: "\u4FDD\u5B58\u8D44\u6599" })] }));
    };
    return (_jsxs(Layout, { style: { minHeight: '100vh', background: '#020617' }, children: [_jsx(Sider, { width: 340, theme: 'light', style: { padding: 16, borderRight: '1px solid #1f2937', display: 'flex', flexDirection: 'column' }, children: _jsxs("div", { style: { display: 'flex', flexDirection: 'column', height: '100%' }, children: [_jsxs(Space, { direction: 'vertical', size: 16, style: { width: '100%', flex: 1, minHeight: 0 }, children: [_jsxs("div", { children: [_jsx(Title, { level: 4, style: { marginBottom: 4 }, children: "AI \u6307\u4EE4\u4E0E\u5DE5\u4F5C\u8BB0\u5F55" }), _jsx(Text, { type: 'secondary', children: "\u5DE6\u680F\u8F93\u5165\u533A\u56FA\u5B9A\u53EF\u89C1\uFF0C\u5DF2\u63A5\u5165\u751F\u6210\u3001\u91CD\u5199\u3001\u6DA6\u8272\u3001\u4E0A\u4E0B\u6587\u9884\u89C8\u3001\u5BA1\u8BA1\u3001\u8FDE\u7EED\u6027\u68C0\u67E5\u3001\u5BFC\u51FA\u4E0E\u5199\u540E\u5EFA\u8BAE\u5165\u53E3\u3002" })] }), _jsxs(Space, { wrap: true, children: [_jsx(Button, { type: 'primary', onClick: () => previewMutation.mutate({ workflowType: 'generate' }), loading: previewMutation.isPending || generateMutation.isPending, children: "\u5199\u4E0B\u4E00\u7AE0" }), _jsx(Select, { value: selectedTargetWordsPerChapter, style: { width: 150 }, options: targetWordOptions, onChange: (value) => setSelectedTargetWordsPerChapter(value), placeholder: '\u9884\u8BA1\u5B57\u6570' }), _jsx(Button, { onClick: () => previewMutation.mutate({ workflowType: 'rewrite' }), disabled: !selectedChapterId, loading: previewMutation.isPending || rewriteMutation.isPending, children: "\u91CD\u5199\u672C\u7AE0" }), _jsx(Button, { onClick: () => previewMutation.mutate({ workflowType: 'audit' }), loading: previewMutation.isPending || auditMutation.isPending, children: "\u5BA1\u8BA1\u672C\u7AE0" }), _jsx(Button, { onClick: () => previewMutation.mutate({ workflowType: 'continuity-check' }), loading: previewMutation.isPending || continuityMutation.isPending, children: "\u68C0\u67E5\u8FDE\u7EED\u6027" })] }), _jsx(Card, { title: '\u5DE5\u4F5C\u8BB0\u5F55', size: 'small', style: { flex: 1, minHeight: 0, overflow: 'auto' }, children: _jsx(List, { dataSource: leftLogs, renderItem: (item) => _jsx(List.Item, { children: item }) }) })] }), _jsxs("div", { style: { paddingTop: 12 }, children: [_jsx(Input.TextArea, { value: command, onChange: (event) => setCommand(event.target.value), rows: 4, placeholder: '\u4F8B\u5982\uFF1A\u7EE7\u7EED\u5199\u3001\u91CD\u5199\u672C\u7AE0\u3001\u6DA6\u8272\u672C\u7AE0\u3001\u5BA1\u8BA1\u672C\u7AE0\u3001\u5BFC\u51FA\u672C\u7AE0\u3001\u68C0\u67E5\u4E00\u4E0B\u524D\u540E\u77DB\u76FE' }), _jsx(Button, { type: 'primary', block: true, style: { marginTop: 8 }, onClick: handleCommand, loading: executeCommandMutation.isPending, children: "\u6267\u884C\u547D\u4EE4" })] })] }) }), _jsx(Content, { style: { padding: 16 }, children: _jsx(Card, { style: { minHeight: 'calc(100vh - 32px)' }, children: _jsxs(Space, { direction: 'vertical', size: 16, style: { width: '100%' }, children: [_jsxs(Space, { style: { width: '100%', justifyContent: 'space-between' }, children: [_jsxs("div", { children: [_jsx(Title, { level: 3, style: { margin: 0 }, children: workbenchQuery.data?.meta.title || '主工作区' }), _jsx(Paragraph, { type: 'secondary', style: { margin: 0 }, children: currentChapter ? `当前章节：${currentChapter.chapter.title}` : '当前还没有章节，先通过右侧或左侧创建一章。' })] }), _jsxs(Space, { children: [_jsx(Segmented, { value: activeView, onChange: (value) => setActiveView(value), options: [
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
                                                ] }), _jsx(Button, { onClick: () => navigate(`/books/${bookId}/dashboard`), children: "\u9879\u76EE\u603B\u63A7\u53F0" }), _jsx(Button, { onClick: () => navigate('/'), children: "\u4E66\u67B6" })] })] }), renderCenter()] }) }) }), _jsx(Sider, { width: 360, theme: 'light', style: { padding: 16, borderLeft: '1px solid #1f2937', overflow: 'auto' }, children: _jsx(Tabs, { defaultActiveKey: 'chapters', items: [
                        {
                            key: 'chapters',
                            label: '章节与流程',
                            children: (_jsxs(Space, { direction: 'vertical', style: { width: '100%' }, children: [_jsx(Card, { title: '\u5DE5\u4F5C\u6D41\u8FDB\u5EA6\u5361', size: 'small', extra: _jsxs(Space, { size: 8, children: [activeWorkflowRun?.status === 'running' ? (_jsx(Button, { danger: true, size: 'small', loading: cancelWorkflowMutation.isPending, onClick: () => cancelWorkflowMutation.mutate(activeWorkflowRun.id), children: "\u7EC8\u6B62\u5F53\u524D\u5DE5\u4F5C\u6D41" })) : null, _jsx(Button, { type: 'link', size: 'small', onClick: () => setIsWorkflowCardCollapsed((current) => !current), children: isWorkflowCardCollapsed ? '展开' : '折叠' })] }), children: activeWorkflowRun ? (_jsxs(Space, { direction: 'vertical', style: { width: '100%' }, children: [_jsx(Text, { children: `${activeWorkflowRun.status === 'running' ? '当前工作流' : '最近工作流'}：${activeWorkflowRun.type} · ${activeWorkflowRun.status}` }), _jsx(Text, { type: 'secondary', children: `开始时间：${new Date(activeWorkflowRun.startedAt).toLocaleString()}` }), isWorkflowCardCollapsed ? (_jsx(Text, { type: 'secondary', children: `步骤数：${activeWorkflowRun.steps.length}，展开后可查看实时步骤详情。` })) : (_jsx(List, { size: 'small', dataSource: activeWorkflowRun.steps, renderItem: (step, index) => (_jsx(List.Item, { children: _jsx(List.Item.Meta, { title: `${index + 1}. ${step.label}`, description: `${step.status}${step.message ? ` · ${step.message}` : ''}` }) })) }))] })) : isWorkflowAwaitingConfirmation ? (_jsxs(Space, { direction: 'vertical', style: { width: '100%' }, children: [_jsx(Text, { children: "\u5F53\u524D\u52A8\u4F5C\u8FD8\u5728\u9884\u89C8\u786E\u8BA4\u9636\u6BB5\u3002" }), _jsx(Text, { type: 'secondary', children: "\u786E\u8BA4\u540E\u624D\u4F1A\u771F\u6B63\u542F\u52A8\u5DE5\u4F5C\u6D41\uFF0C\u5E76\u5728\u8FD9\u91CC\u663E\u793A\u5B9E\u65F6\u8FDB\u5EA6\u3002" })] })) : (_jsxs(Space, { direction: 'vertical', style: { width: '100%' }, children: [_jsx(Text, { children: "\u5F53\u524D\u8FD8\u6CA1\u6709\u5DE5\u4F5C\u6D41\u8BB0\u5F55\u3002" }), _jsx(Text, { type: 'secondary', children: "\u63A5\u5165\u6A21\u578B\u540E\u70B9\u51FB\u201C\u5199\u4E0B\u4E00\u7AE0\u201D\uFF0C\u8FD9\u91CC\u4F1A\u663E\u793A\u9884\u68C0\u3001\u4E0A\u4E0B\u6587\u3001\u6A21\u578B\u8C03\u7528\u3001\u4FDD\u5B58\u7AE0\u8282\u7B49\u771F\u5B9E\u6B65\u9AA4\u3002" })] })) }), _jsxs(Card, { title: '\u7AE0\u8282\u5217\u8868', size: 'small', children: [_jsx(List, { dataSource: workbenchQuery.data?.chapters ?? [], locale: { emptyText: '暂无章节，点击“写下一章”后会自动新增并选中。' }, renderItem: (item) => (_jsx(List.Item, { style: { cursor: 'pointer', background: item.id === selectedChapterId ? '#e0e7ff' : undefined, borderRadius: 8, paddingInline: 12 }, onClick: () => {
                                                        setSelectedChapterId(item.id);
                                                        setActiveView('chapter');
                                                    }, children: _jsx(List.Item.Meta, { title: `第 ${item.number} 章 · ${item.title}`, description: `${item.wordCount} 字` }) })) }), _jsx(Button, { type: 'dashed', block: true, onClick: () => createChapterMutation.mutate(), loading: createChapterMutation.isPending, children: "\u65B0\u5EFA\u7A7A\u7AE0\u8282" })] })] }))
                        },
                        {
                            key: 'cards',
                            label: '资料卡',
                            children: (_jsxs(Space, { direction: 'vertical', style: { width: '100%' }, children: [_jsx(Button, { block: true, onClick: () => setActiveView('characters'), children: "\u89D2\u8272\u5361" }), _jsx(Button, { block: true, onClick: () => setActiveView('status'), children: "\u72B6\u6001\u5361" }), _jsx(Button, { block: true, onClick: () => setActiveView('plotThreads'), children: "\u4F0F\u7B14\u6C60" }), _jsx(Button, { block: true, onClick: () => setActiveView('world'), children: "\u4E16\u754C\u89C2" }), _jsx(Button, { block: true, onClick: () => setActiveView('rules'), children: "\u89C4\u5219" }), _jsx(Button, { block: true, onClick: () => setActiveView('outline'), children: "\u5377\u7EB2" }), _jsx(Button, { block: true, onClick: () => setActiveView('summary'), children: "Summary" })] }))
                        },
                        {
                            key: 'tools',
                            label: '工具',
                            children: (_jsxs(Space, { direction: 'vertical', style: { width: '100%' }, children: [_jsx(Button, { block: true, onClick: () => setModelDrawerOpen(true), children: "\u6A21\u578B\u7BA1\u7406" }), _jsx(Button, { block: true, onClick: () => setActiveView('templates'), children: "\u63D0\u793A\u8BCD\u6A21\u677F" }), _jsx(Button, { block: true, onClick: () => setActiveView('chapterGoals'), children: "\u7AE0\u8282\u76EE\u6807\u5361" }), _jsx(Button, { block: true, onClick: () => previewMutation.mutate({ workflowType: 'generate' }), loading: previewMutation.isPending, children: "\u4E0A\u4E0B\u6587\u9884\u89C8" }), _jsx(Button, { block: true, onClick: () => setVersionModalOpen(true), disabled: !selectedChapterId, children: "\u7248\u672C\u5386\u53F2" }), _jsx(Button, { block: true, onClick: () => setImportDrawerOpen(true), children: "\u5BFC\u5165\u8BBE\u5B9A" }), _jsx(Button, { block: true, onClick: () => previewMutation.mutate({ workflowType: 'rewrite' }), disabled: !selectedChapterId, loading: previewMutation.isPending || rewriteMutation.isPending, children: "\u91CD\u5199\u672C\u7AE0" }), _jsx(Button, { block: true, onClick: () => previewMutation.mutate({ workflowType: 'polish' }), disabled: !selectedChapterId, loading: previewMutation.isPending || polishMutation.isPending, children: "\u6DA6\u8272\u672C\u7AE0" }), _jsx(Button, { block: true, onClick: () => exportChapterMutation.mutate(), disabled: !selectedChapterId, loading: exportChapterMutation.isPending, children: "\u5BFC\u51FA\u672C\u7AE0" }), _jsx(Button, { block: true, onClick: () => exportBookMutation.mutate(), loading: exportBookMutation.isPending, children: "\u5BFC\u51FA\u5168\u4E66" }), _jsx(Button, { block: true, onClick: () => previewMutation.mutate({ workflowType: 'audit' }), loading: previewMutation.isPending || auditMutation.isPending, children: "\u5BA1\u8BA1\u672C\u7AE0" }), _jsx(Button, { block: true, onClick: () => previewMutation.mutate({ workflowType: 'continuity-check' }), loading: previewMutation.isPending || continuityMutation.isPending, children: "\u8FDE\u7EED\u6027\u68C0\u67E5" }), _jsx(Button, { block: true, onClick: () => previewMutation.mutate({ workflowType: 'hype-check' }), loading: previewMutation.isPending || hypeMutation.isPending, children: "\u723D\u70B9 / \u671F\u5F85\u70B9\u68C0\u6D4B" }), _jsx(Button, { block: true, onClick: () => postwriteMutation.mutate(), loading: postwriteMutation.isPending, children: "\u5199\u540E\u8D44\u6599\u66F4\u65B0\u5EFA\u8BAE" })] }))
                        }
                    ] }) }), _jsx(Drawer, { title: '\u5BFC\u5165\u8BBE\u5B9A\u548C\u5927\u7EB2', open: importDrawerOpen, onClose: () => setImportDrawerOpen(false), width: 760, children: _jsxs(Space, { direction: 'vertical', size: 16, style: { width: '100%' }, children: [_jsx(Card, { title: '\u5BFC\u5165\u8DEF\u5F84', size: 'small', children: _jsxs(Space, { direction: 'vertical', size: 12, style: { width: '100%' }, children: [_jsx(Input, { value: importSourcePath, onChange: (event) => setImportSourcePath(event.target.value), placeholder: '\u8F93\u5165\u5355\u4E2A .md \u6587\u4EF6\u8DEF\u5F84\u6216 Markdown \u6587\u4EF6\u5939\u8DEF\u5F84' }), _jsx(Button, { type: 'primary', onClick: () => previewImportMutation.mutate(), loading: previewImportMutation.isPending, children: "\u751F\u6210\u5BFC\u5165\u9884\u89C8" })] }) }), _jsxs(Card, { title: '\u5BFC\u5165\u9884\u89C8', size: 'small', children: [_jsx(List, { dataSource: importPreviewItems, locale: { emptyText: '先输入导入路径，再生成预览。' }, renderItem: (item) => (_jsx(List.Item, { children: _jsxs(Space, { direction: 'vertical', size: 12, style: { width: '100%' }, children: [_jsxs(Space, { children: [_jsx(Tag, { color: item.confidence === 'high' ? 'green' : item.confidence === 'medium' ? 'gold' : 'default', children: item.confidence }), _jsx(Text, { strong: true, children: item.fileName }), _jsx(Text, { type: 'secondary', children: item.sourcePath })] }), _jsx(Select, { value: importTargetDrafts[item.id], placeholder: '\u9009\u62E9\u5BFC\u5165\u76EE\u6807', options: [
                                                        { label: '角色卡', value: 'characters' },
                                                        { label: '伏笔池', value: 'plotThreads' },
                                                        { label: '状态卡', value: 'status' },
                                                        { label: '世界观', value: 'world' },
                                                        { label: '规则', value: 'rules' },
                                                        { label: '卷纲', value: 'outline' },
                                                        { label: 'Summary', value: 'summary' }
                                                    ], onChange: (value) => setImportTargetDrafts((current) => ({
                                                        ...current,
                                                        [item.id]: value
                                                    })) }), _jsx(Input.TextArea, { rows: 8, value: importContentDrafts[item.id] ?? item.content, onChange: (event) => setImportContentDrafts((current) => ({
                                                        ...current,
                                                        [item.id]: event.target.value
                                                    })) }), _jsxs(Text, { type: 'secondary', children: ["\u8BC6\u522B\u7ED3\u679C\uFF1A", item.detectedType, " \u00B7 \u9884\u89C8\uFF1A", item.preview || '空内容'] })] }) })) }), _jsx(Button, { type: 'primary', style: { marginTop: 12 }, disabled: !importPreviewItems.length || importPreviewItems.some((item) => !importTargetDrafts[item.id]), loading: applyImportMutation.isPending, onClick: () => applyImportMutation.mutate(), children: "\u786E\u8BA4\u5199\u5165\u672C\u5730\u8D44\u6599" })] })] }) }), _jsx(Drawer, { title: '\u6A21\u578B\u7BA1\u7406', open: modelDrawerOpen, onClose: () => setModelDrawerOpen(false), width: 560, children: _jsxs(Space, { direction: 'vertical', size: 16, style: { width: '100%' }, children: [_jsx(Card, { title: '\u65B0\u589E\u6A21\u578B\u914D\u7F6E', size: 'small', children: _jsxs(Form, { form: providerForm, layout: 'vertical', onValuesChange: (changedValues) => {
                                    if ('name' in changedValues || 'apiBase' in changedValues || 'apiKey' in changedValues) {
                                        setProbedProviderDraft(null);
                                    }
                                }, onFinish: (values) => createProviderMutation.mutate(values), children: [_jsx(Form.Item, { name: 'name', label: '\u914D\u7F6E\u540D\u79F0', rules: [{ required: true, message: '请输入配置名称' }], children: _jsx(Input, { placeholder: '\u4F8B\u5982\uFF1AOpenAI \u517C\u5BB9\u672C\u5730\u7F51\u5173' }) }), _jsx(Form.Item, { name: 'apiBase', label: 'API Base URL', rules: [{ required: true, message: '请输入 API Base URL' }], children: _jsx(Input, { placeholder: '\u4F8B\u5982\uFF1Ahttp://127.0.0.1:8000 \u6216 http://127.0.0.1:8000/v1' }) }), _jsx(Form.Item, { name: 'apiKey', label: 'API Key', rules: [{ required: true, message: '请输入 API Key' }], children: _jsx(Input.Password, { placeholder: 'Bearer Key' }) }), _jsxs(Space, { children: [_jsx(Button, { onClick: () => {
                                                    const values = providerForm.getFieldsValue();
                                                    probeMutation.mutate({ apiBase: values.apiBase, apiKey: values.apiKey });
                                                }, loading: probeMutation.isPending, children: "\u63A2\u6D4B\u6A21\u578B" }), _jsx(Button, { type: 'primary', htmlType: 'submit', loading: createProviderMutation.isPending, children: "\u4FDD\u5B58\u914D\u7F6E" })] })] }) }), _jsx(Card, { title: '\u5DF2\u6709\u6A21\u578B\u914D\u7F6E', size: 'small', children: _jsx(List, { dataSource: providersQuery.data ?? [], locale: { emptyText: '还没有模型配置，先新增一个。' }, renderItem: (provider) => {
                                    const defaultModel = defaultModelQuery.data;
                                    return (_jsx(List.Item, { children: _jsxs(Space, { direction: 'vertical', style: { width: '100%' }, children: [_jsxs(Space, { style: { width: '100%', justifyContent: 'space-between' }, children: [_jsxs("div", { children: [_jsx(Text, { strong: true, children: provider.name }), _jsx("div", { children: _jsx(Text, { type: 'secondary', children: provider.apiBase }) })] }), _jsx(Button, { onClick: () => refreshProviderMutation.mutate(provider.id), loading: refreshProviderMutation.isPending, children: "\u5237\u65B0\u6A21\u578B\u5217\u8868" })] }), _jsx(Select, { placeholder: '\u9009\u62E9\u5F53\u524D\u6A21\u578B', value: provider.selectedModel, options: provider.detectedModels.map((modelId) => ({ label: modelId, value: modelId })), onChange: (modelId) => selectModelMutation.mutate({ providerId: provider.id, modelId }) }), _jsx(Button, { type: defaultModel?.providerId === provider.id ? 'primary' : 'default', onClick: () => provider.selectedModel &&
                                                        setDefaultModelMutation.mutate({ providerId: provider.id, modelId: provider.selectedModel }), disabled: !provider.selectedModel, loading: setDefaultModelMutation.isPending, children: defaultModel?.providerId === provider.id ? `默认模型：${defaultModel.modelId}` : '设为默认模型' })] }) }));
                                } }) })] }) }), _jsx(Modal, { title: pendingWorkflowType === 'rewrite'
                    ? '重写本章前的上下文预览'
                    : pendingWorkflowType === 'polish'
                        ? '润色本章前的上下文预览'
                        : pendingWorkflowType === 'audit'
                            ? '审计本章前的上下文预览'
                            : pendingWorkflowType === 'continuity-check'
                                ? '连续性检查前的上下文预览'
                                : pendingWorkflowType === 'hype-check'
                                    ? '爽点 / 期待点检测前的上下文预览'
                                    : '生成下一章前的上下文预览', open: previewModalOpen, onCancel: () => setPreviewModalOpen(false), onOk: () => {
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
                }, okText: pendingWorkflowType === 'rewrite'
                    ? '确认重写'
                    : pendingWorkflowType === 'polish'
                        ? '确认润色'
                        : pendingWorkflowType === 'audit'
                            ? '确认审计'
                            : pendingWorkflowType === 'continuity-check'
                                ? '确认检查'
                                : pendingWorkflowType === 'hype-check'
                                    ? '确认检测'
                                    : '确认生成', cancelText: '\u53D6\u6D88', okButtonProps: {
                    disabled: previewBlockers.length > 0,
                    loading: generateMutation.isPending ||
                        rewriteMutation.isPending ||
                        polishMutation.isPending ||
                        auditMutation.isPending ||
                        continuityMutation.isPending ||
                        hypeMutation.isPending
                }, width: 860, children: _jsxs(Space, { direction: 'vertical', size: 16, style: { width: '100%' }, children: [previewBlockers.length > 0 ? (_jsxs(Card, { size: 'small', title: '\u963B\u585E\u9879', children: [_jsx(List, { dataSource: previewBlockers, renderItem: (item) => _jsx(List.Item, { children: item }) }), activeWorkflowRun?.status === 'running' ? (_jsx(Button, { danger: true, size: 'small', loading: cancelWorkflowMutation.isPending, onClick: () => cancelWorkflowMutation.mutate(activeWorkflowRun.id), children: "\u7EC8\u6B62\u5F53\u524D\u5DE5\u4F5C\u6D41" })) : null] })) : null, previewWarnings.length > 0 ? (_jsx(Card, { size: 'small', title: '\u98CE\u9669\u63D0\u793A', children: _jsx(List, { dataSource: previewWarnings, renderItem: (item) => _jsx(List.Item, { children: item }) }) })) : null, contextPreview ? (_jsxs(Space, { direction: 'vertical', size: 12, style: { width: '100%' }, children: [_jsx(Card, { size: 'small', title: '\u672C\u6B21\u4F1A\u8BFB\u53D6\u7684\u6838\u5FC3\u8D44\u6599', children: _jsxs(Space, { direction: 'vertical', children: [_jsxs(Text, { children: ["\u4E66\u7C4D\uFF1A", contextPreview.meta.title, " / ", contextPreview.meta.genre] }), _jsxs(Text, { children: ["\u672C\u6B21\u76EE\u6807\u5B57\u6570\uFF1A", contextPreview.effectiveTargetWordsPerChapter, " \u5B57"] }), _jsxs(Text, { children: ["\u4E66\u7C4D\u9ED8\u8BA4\uFF1A", contextPreview.meta.targetWordsPerChapter, " \u5B57"] }), _jsxs(Text, { children: ["\u5F53\u524D\u7AE0\uFF1A", contextPreview.currentChapter ? `${contextPreview.currentChapter.title} (${contextPreview.currentChapter.wordCount} 字)` : '无'] }), _jsxs(Text, { children: ["\u4E0A\u4E00\u7AE0\uFF1A", contextPreview.previousChapter ? `${contextPreview.previousChapter.title} (${contextPreview.previousChapter.wordCount} 字)` : '无'] }), _jsxs(Text, { children: ["\u6700\u8FD1\u7AE0\u8282\uFF1A", contextPreview.recentChapters.map((item) => item.title).join('、') || '无'] }), _jsxs(Text, { children: ["\u4E3B\u8981\u89D2\u8272\u6570\uFF1A", contextPreview.characterCount] }), _jsxs(Text, { children: ["\u672A\u89E3\u51B3\u4F0F\u7B14\uFF1A", contextPreview.unresolvedPlotThreads] }), _jsxs(Text, { children: ["\u63D0\u793A\u8BCD\u6A21\u677F\uFF1A", contextPreview.templateName] }), _jsxs(Text, { children: ["\u6A21\u578B\uFF1A", contextPreview.model ? `${contextPreview.model.providerName} / ${contextPreview.model.modelId}` : '未配置'] })] }) }), _jsx(Card, { size: 'small', title: '\u7AE0\u8282\u76EE\u6807\u5361', children: contextPreview.chapterGoal ? (_jsxs(Space, { direction: 'vertical', children: [_jsxs(Text, { children: ["\u6807\u9898\uFF1A", contextPreview.chapterGoal.title || '未命名目标卡'] }), _jsxs(Text, { children: ["\u5267\u60C5\u76EE\u6807\uFF1A", contextPreview.chapterGoal.plotGoal || '未填写'] }), _jsxs(Text, { children: ["\u60C5\u7EEA\u76EE\u6807\uFF1A", contextPreview.chapterGoal.emotionGoal || '未填写'] }), _jsxs(Text, { children: ["\u51B2\u7A81\u76EE\u6807\uFF1A", contextPreview.chapterGoal.conflictGoal || '未填写'] }), _jsxs(Text, { children: ["\u7ED3\u5C3E\u671F\u5F85\u70B9\uFF1A", contextPreview.chapterGoal.endingHook || '未填写'] })] })) : (_jsx(Text, { type: 'secondary', children: "\u5F53\u524D\u8FD8\u6CA1\u6709\u53EF\u7528\u7AE0\u8282\u76EE\u6807\u5361\uFF0C\u5EFA\u8BAE\u5148\u8865\u5145\u540E\u518D\u751F\u6210\u3002" })) }), _jsx(Card, { size: 'small', title: '\u8BBE\u5B9A\u6458\u8981', children: _jsxs(Space, { direction: 'vertical', children: [_jsxs(Text, { children: ["\u72B6\u6001\u5361\u6458\u8981\uFF1A", contextPreview.statusSummary || '空'] }), _jsxs(Text, { children: ["\u4E16\u754C\u89C2\u6458\u8981\uFF1A", contextPreview.worldSummary || '空'] }), _jsxs(Text, { children: ["\u89C4\u5219\u6458\u8981\uFF1A", contextPreview.rulesSummary || '空'] }), _jsxs(Text, { children: ["\u5377\u7EB2\u6458\u8981\uFF1A", contextPreview.outlineSummary || '空'] }), _jsxs(Text, { children: ["Summary \u6458\u8981\uFF1A", contextPreview.summarySummary || '空'] })] }) })] })) : (_jsx(Text, { type: 'secondary', children: "\u5F53\u524D\u6CA1\u6709\u53EF\u5C55\u793A\u7684\u4E0A\u4E0B\u6587\u9884\u89C8\u3002" }))] }) }), _jsx(Modal, { title: '\u7AE0\u8282\u7248\u672C\u5386\u53F2', open: versionModalOpen, onCancel: () => setVersionModalOpen(false), footer: null, width: 1100, children: _jsxs(Layout, { style: { background: 'transparent' }, children: [_jsx(Sider, { width: 320, theme: 'light', style: { background: 'transparent', paddingRight: 16 }, children: _jsx(List, { loading: chapterVersionsQuery.isLoading, dataSource: chapterVersionsQuery.data ?? [], locale: { emptyText: '当前章节还没有版本记录。' }, renderItem: (item) => (_jsx(List.Item, { style: {
                                        cursor: 'pointer',
                                        background: item.versionId === selectedVersionId ? '#e0e7ff' : undefined,
                                        borderRadius: 8,
                                        paddingInline: 12
                                    }, onClick: () => setSelectedVersionId(item.versionId), children: _jsx(List.Item.Meta, { title: `${item.versionId} · ${item.source}`, description: `${new Date(item.createdAt).toLocaleString()}${item.modelId ? ` · ${item.modelId}` : ''}${item.note ? ` · ${item.note}` : ''}` }) })) }) }), _jsx(Content, { children: chapterVersionDetailQuery.isLoading ? (_jsx(Spin, {})) : versionDetail ? (_jsxs(Space, { direction: 'vertical', size: 16, style: { width: '100%' }, children: [_jsxs(Space, { style: { width: '100%', justifyContent: 'space-between' }, children: [_jsxs("div", { children: [_jsx(Text, { strong: true, children: versionDetail.meta.versionId }), _jsx("div", { children: _jsx(Text, { type: 'secondary', children: versionDetail.meta.note || '无备注' }) })] }), _jsx(Button, { type: 'primary', loading: restoreVersionMutation.isPending, onClick: () => restoreVersionMutation.mutate(versionDetail.meta.versionId), children: "\u6062\u590D\u4E3A\u5F53\u524D\u7248\u672C" })] }), _jsx(Card, { size: 'small', title: '\u7248\u672C\u5DEE\u5F02\u5BF9\u6BD4', children: _jsxs(Space, { direction: 'vertical', size: 12, style: { width: '100%' }, children: [_jsx(Text, { type: 'secondary', children: "\u5DE6\u4FA7\u662F\u5386\u53F2\u7248\u672C\uFF0C\u53F3\u4FA7\u662F\u5F53\u524D\u6B63\u6587\u3002\u9AD8\u4EAE\u8868\u793A\u65B0\u589E\u3001\u5220\u9664\u6216\u4FEE\u6539\u3002" }), _jsxs("div", { style: {
                                                        display: 'grid',
                                                        gridTemplateColumns: '1fr 1fr',
                                                        gap: 12,
                                                        maxHeight: 520,
                                                        overflow: 'auto',
                                                        border: '1px solid #e5e7eb',
                                                        borderRadius: 8,
                                                        padding: 12,
                                                        background: '#fafafa'
                                                    }, children: [_jsx("div", { style: { fontWeight: 600 }, children: "\u5386\u53F2\u7248\u672C" }), _jsx("div", { style: { fontWeight: 600 }, children: "\u5F53\u524D\u6B63\u6587" }), versionDiffLines.map((line, index) => {
                                                            const leftBackground = line.type === 'removed' ? '#fff1f0' : line.type === 'changed' ? '#fff7e6' : 'transparent';
                                                            const rightBackground = line.type === 'added' ? '#f6ffed' : line.type === 'changed' ? '#fff7e6' : 'transparent';
                                                            return (_jsxs(_Fragment, { children: [_jsxs("div", { style: {
                                                                            background: leftBackground,
                                                                            whiteSpace: 'pre-wrap',
                                                                            fontFamily: 'monospace',
                                                                            padding: '4px 8px',
                                                                            borderRadius: 4,
                                                                            minHeight: 28
                                                                        }, children: [_jsx(Text, { type: 'secondary', style: { marginRight: 8 }, children: index + 1 }), line.left || ' '] }, `${line.key}-left`), _jsxs("div", { style: {
                                                                            background: rightBackground,
                                                                            whiteSpace: 'pre-wrap',
                                                                            fontFamily: 'monospace',
                                                                            padding: '4px 8px',
                                                                            borderRadius: 4,
                                                                            minHeight: 28
                                                                        }, children: [_jsx(Text, { type: 'secondary', style: { marginRight: 8 }, children: index + 1 }), line.right || ' '] }, `${line.key}-right`)] }));
                                                        })] })] }) })] })) : (_jsx(Text, { type: 'secondary', children: "\u9009\u62E9\u5DE6\u4FA7\u7248\u672C\u540E\uFF0C\u8FD9\u91CC\u4F1A\u663E\u793A\u7248\u672C\u5185\u5BB9\u4E0E\u5F53\u524D\u6B63\u6587\u5BF9\u6BD4\u3002" })) })] }) })] }));
};
