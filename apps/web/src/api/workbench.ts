import type {
  ChapterDetail,
  ChapterGoalCard,
  ChapterVersionDetail,
  ChapterVersionMeta,
  CharacterCard,
  DeleteChapterResponse,
  CommandExecuteInput,
  CommandExecuteResult,
  CommandParseInput,
  CommandParseResult,
  ImportApplyInput,
  ImportApplyResult,
  ImportPreviewResponse,
  WorkflowChapterResponse,
  WorkflowPreviewResponse,
  WorkflowRun,
  WorkflowRunEvent,
  MarkdownCards,
  PlotThread,
  PostwriteSuggestion,
  PostwriteSuggestionActionResult,
  PostwriteSuggestionApplyInput,
  PostwriteSuggestionRejectInput,
  PromptTemplate,
  PromptTemplateUpdateInput,
  ReportRecord,
  RestoreChapterVersionResponse,
  WorkbenchData
} from '@mynovel/shared/types';
import { apiFetch, createApiEventSource } from './client';

export const getWorkbench = (bookId: string) => apiFetch<WorkbenchData>(`/books/${bookId}/workbench`);

export const parseWorkbenchCommand = (bookId: string, payload: CommandParseInput) =>
  apiFetch<CommandParseResult>(`/books/${bookId}/commands/parse`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });

export const executeWorkbenchCommand = (bookId: string, payload: CommandExecuteInput) =>
  apiFetch<CommandExecuteResult>(`/books/${bookId}/commands/execute`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });

export const subscribeWorkbenchEvents = (
  bookId: string,
  onRunUpdate: (event: WorkflowRunEvent) => void
) => {
  const source = createApiEventSource(`/books/${bookId}/workbench/events`);
  source.addEventListener('workflow-run-updated', (message) => {
    const event = JSON.parse((message as MessageEvent<string>).data) as WorkflowRunEvent;
    onRunUpdate(event);
  });
  return source;
};

export const getChapter = (bookId: string, chapterId: string) =>
  apiFetch<ChapterDetail>(`/books/${bookId}/chapters/${chapterId}`);

export const getChapterVersions = (bookId: string, chapterId: string) =>
  apiFetch<ChapterVersionMeta[]>(`/books/${bookId}/chapters/${chapterId}/versions`);

export const getChapterVersionDetail = (bookId: string, chapterId: string, versionId: string) =>
  apiFetch<ChapterVersionDetail>(`/books/${bookId}/chapters/${chapterId}/versions/${versionId}`);

export const createChapter = (bookId: string, title?: string) =>
  apiFetch(`/books/${bookId}/chapters`, {
    method: 'POST',
    body: JSON.stringify({ title })
  });

export const saveChapter = (bookId: string, chapterId: string, payload: { title?: string; content: string }) =>
  apiFetch(`/books/${bookId}/chapters/${chapterId}`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });

export const restoreChapterVersion = (bookId: string, chapterId: string, versionId: string) =>
  apiFetch<RestoreChapterVersionResponse>(`/books/${bookId}/chapters/${chapterId}/restore-version`, {
    method: 'POST',
    body: JSON.stringify({ versionId })
  });

export const deleteChapter = (bookId: string, chapterId: string) =>
  apiFetch<DeleteChapterResponse>(`/books/${bookId}/chapters/${chapterId}`, {
    method: 'DELETE'
  });

export const saveCharacters = (bookId: string, characters: CharacterCard[]) =>
  apiFetch(`/books/${bookId}/cards/characters`, {
    method: 'PUT',
    body: JSON.stringify({ characters })
  });

export const savePlotThreads = (bookId: string, plotThreads: PlotThread[]) =>
  apiFetch(`/books/${bookId}/cards/plot-threads`, {
    method: 'PUT',
    body: JSON.stringify({ plotThreads })
  });

export const saveChapterGoals = (bookId: string, chapterGoals: ChapterGoalCard[]) =>
  apiFetch(`/books/${bookId}/cards/chapter-goals`, {
    method: 'PUT',
    body: JSON.stringify({ chapterGoals })
  });

export const saveMarkdownCard = (bookId: string, name: keyof MarkdownCards, content: string) =>
  apiFetch(`/books/${bookId}/cards/${name}`, {
    method: 'PUT',
    body: JSON.stringify({ content })
  });

export const getGeneratePreview = (bookId: string, payload?: { requestedTargetWords?: number }) =>
  apiFetch<WorkflowPreviewResponse>(`/books/${bookId}/workflows/generate/preview`, {
    method: 'POST',
    body: JSON.stringify(payload ?? {})
  });

export const generateNextChapter = (
  bookId: string,
  payload?: { userCommand?: string; requestedTitle?: string; requestedTargetWords?: number },
  init?: Pick<RequestInit, 'signal'>
) =>
  apiFetch<WorkflowChapterResponse>(`/books/${bookId}/workflows/generate`, {
    method: 'POST',
    body: JSON.stringify(payload ?? {}),
    signal: init?.signal
  });

export const getRewritePreview = (bookId: string) =>
  apiFetch<WorkflowPreviewResponse>(`/books/${bookId}/workflows/rewrite/preview`, {
    method: 'POST'
  });

export const rewriteChapter = (bookId: string, payload?: { userCommand?: string }, init?: Pick<RequestInit, 'signal'>) =>
  apiFetch<WorkflowChapterResponse>(`/books/${bookId}/workflows/rewrite`, {
    method: 'POST',
    body: JSON.stringify(payload ?? {}),
    signal: init?.signal
  });

export const getPolishPreview = (bookId: string) =>
  apiFetch<WorkflowPreviewResponse>(`/books/${bookId}/workflows/polish/preview`, {
    method: 'POST'
  });

export const polishChapter = (bookId: string, payload?: { userCommand?: string }, init?: Pick<RequestInit, 'signal'>) =>
  apiFetch<WorkflowChapterResponse>(`/books/${bookId}/workflows/polish`, {
    method: 'POST',
    body: JSON.stringify(payload ?? {}),
    signal: init?.signal
  });

export const listPromptTemplates = (bookId: string) =>
  apiFetch<PromptTemplate[]>(`/books/${bookId}/prompts/templates`);

export const savePromptTemplates = (bookId: string, payload: PromptTemplateUpdateInput) =>
  apiFetch<{ ok: true }>(`/books/${bookId}/prompts/templates`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });

export const resetPromptTemplates = (bookId: string) =>
  apiFetch<PromptTemplate[]>(`/books/${bookId}/prompts/templates/reset`, {
    method: 'POST'
  });

export const getAuditPreview = (bookId: string) =>
  apiFetch<WorkflowPreviewResponse>(`/books/${bookId}/reports/audit/preview`, {
    method: 'POST'
  });

export const runAuditReport = (bookId: string, payload?: { chapterId?: string }, init?: Pick<RequestInit, 'signal'>) =>
  apiFetch<ReportRecord>(`/books/${bookId}/reports/audit`, {
    method: 'POST',
    body: JSON.stringify(payload ?? {}),
    signal: init?.signal
  });

export const getContinuityPreview = (bookId: string) =>
  apiFetch<WorkflowPreviewResponse>(`/books/${bookId}/reports/continuity-check/preview`, {
    method: 'POST'
  });

export const runContinuityCheck = (bookId: string, payload?: { chapterId?: string }, init?: Pick<RequestInit, 'signal'>) =>
  apiFetch<ReportRecord>(`/books/${bookId}/reports/continuity-check`, {
    method: 'POST',
    body: JSON.stringify(payload ?? {}),
    signal: init?.signal
  });

export const getHypePreview = (bookId: string) =>
  apiFetch<WorkflowPreviewResponse>(`/books/${bookId}/reports/hype-check/preview`, {
    method: 'POST'
  });

export const runHypeCheck = (bookId: string, payload?: { chapterId?: string }, init?: Pick<RequestInit, 'signal'>) =>
  apiFetch<ReportRecord>(`/books/${bookId}/reports/hype-check`, {
    method: 'POST',
    body: JSON.stringify(payload ?? {}),
    signal: init?.signal
  });

export const cancelWorkflowRun = (bookId: string, runId: string) =>
  apiFetch<WorkflowRun>(`/books/${bookId}/workflows/${runId}/cancel`, {
    method: 'POST'
  });

export const getPostwriteSuggestions = (bookId: string, payload?: { chapterId?: string }) =>
  apiFetch<PostwriteSuggestion[]>(`/books/${bookId}/reports/postwrite-suggestions`, {
    method: 'POST',
    body: JSON.stringify(payload ?? {})
  });

export const applyPostwriteSuggestion = (bookId: string, payload: PostwriteSuggestionApplyInput) =>
  apiFetch<PostwriteSuggestionActionResult>(`/books/${bookId}/reports/postwrite-suggestions/apply`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });

export const rejectPostwriteSuggestion = (bookId: string, payload: PostwriteSuggestionRejectInput) =>
  apiFetch<PostwriteSuggestionActionResult>(`/books/${bookId}/reports/postwrite-suggestions/reject`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });

export const previewImport = (bookId: string, sourcePath: string) =>
  apiFetch<ImportPreviewResponse>(`/books/${bookId}/import/preview`, {
    method: 'POST',
    body: JSON.stringify({ sourcePath })
  });

export const applyImport = (bookId: string, payload: ImportApplyInput) =>
  apiFetch<ImportApplyResult>(`/books/${bookId}/import/apply`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });

export const exportChapter = (bookId: string, chapterId: string) =>
  apiFetch<{ fileName: string; content: string }>(`/books/${bookId}/export/chapter`, {
    method: 'POST',
    body: JSON.stringify({ chapterId })
  });

export const exportBook = (bookId: string) =>
  apiFetch<{ fileName: string; content: string }>(`/books/${bookId}/export/book`, {
    method: 'POST'
  });
