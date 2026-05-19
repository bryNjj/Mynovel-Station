import { apiFetch, createApiEventSource } from './client';
export const getWorkbench = (bookId) => apiFetch(`/books/${bookId}/workbench`);
export const parseWorkbenchCommand = (bookId, payload) => apiFetch(`/books/${bookId}/commands/parse`, {
    method: 'POST',
    body: JSON.stringify(payload)
});
export const executeWorkbenchCommand = (bookId, payload) => apiFetch(`/books/${bookId}/commands/execute`, {
    method: 'POST',
    body: JSON.stringify(payload)
});
export const subscribeWorkbenchEvents = (bookId, onRunUpdate) => {
    const source = createApiEventSource(`/books/${bookId}/workbench/events`);
    source.addEventListener('workflow-run-updated', (message) => {
        const event = JSON.parse(message.data);
        onRunUpdate(event);
    });
    return source;
};
export const getChapter = (bookId, chapterId) => apiFetch(`/books/${bookId}/chapters/${chapterId}`);
export const getChapterVersions = (bookId, chapterId) => apiFetch(`/books/${bookId}/chapters/${chapterId}/versions`);
export const getChapterVersionDetail = (bookId, chapterId, versionId) => apiFetch(`/books/${bookId}/chapters/${chapterId}/versions/${versionId}`);
export const createChapter = (bookId, title) => apiFetch(`/books/${bookId}/chapters`, {
    method: 'POST',
    body: JSON.stringify({ title })
});
export const saveChapter = (bookId, chapterId, payload) => apiFetch(`/books/${bookId}/chapters/${chapterId}`, {
    method: 'PUT',
    body: JSON.stringify(payload)
});
export const restoreChapterVersion = (bookId, chapterId, versionId) => apiFetch(`/books/${bookId}/chapters/${chapterId}/restore-version`, {
    method: 'POST',
    body: JSON.stringify({ versionId })
});
export const deleteChapter = (bookId, chapterId) => apiFetch(`/books/${bookId}/chapters/${chapterId}`, {
    method: 'DELETE'
});
export const saveCharacters = (bookId, characters) => apiFetch(`/books/${bookId}/cards/characters`, {
    method: 'PUT',
    body: JSON.stringify({ characters })
});
export const savePlotThreads = (bookId, plotThreads) => apiFetch(`/books/${bookId}/cards/plot-threads`, {
    method: 'PUT',
    body: JSON.stringify({ plotThreads })
});
export const saveChapterGoals = (bookId, chapterGoals) => apiFetch(`/books/${bookId}/cards/chapter-goals`, {
    method: 'PUT',
    body: JSON.stringify({ chapterGoals })
});
export const saveMarkdownCard = (bookId, name, content) => apiFetch(`/books/${bookId}/cards/${name}`, {
    method: 'PUT',
    body: JSON.stringify({ content })
});
export const getGeneratePreview = (bookId, payload) => apiFetch(`/books/${bookId}/workflows/generate/preview`, {
    method: 'POST',
    body: JSON.stringify(payload ?? {})
});
export const generateNextChapter = (bookId, payload, init) => apiFetch(`/books/${bookId}/workflows/generate`, {
    method: 'POST',
    body: JSON.stringify(payload ?? {}),
    signal: init?.signal
});
export const getRewritePreview = (bookId) => apiFetch(`/books/${bookId}/workflows/rewrite/preview`, {
    method: 'POST'
});
export const rewriteChapter = (bookId, payload, init) => apiFetch(`/books/${bookId}/workflows/rewrite`, {
    method: 'POST',
    body: JSON.stringify(payload ?? {}),
    signal: init?.signal
});
export const getPolishPreview = (bookId) => apiFetch(`/books/${bookId}/workflows/polish/preview`, {
    method: 'POST'
});
export const polishChapter = (bookId, payload, init) => apiFetch(`/books/${bookId}/workflows/polish`, {
    method: 'POST',
    body: JSON.stringify(payload ?? {}),
    signal: init?.signal
});
export const listPromptTemplates = (bookId) => apiFetch(`/books/${bookId}/prompts/templates`);
export const savePromptTemplates = (bookId, payload) => apiFetch(`/books/${bookId}/prompts/templates`, {
    method: 'PUT',
    body: JSON.stringify(payload)
});
export const resetPromptTemplates = (bookId) => apiFetch(`/books/${bookId}/prompts/templates/reset`, {
    method: 'POST'
});
export const getAuditPreview = (bookId) => apiFetch(`/books/${bookId}/reports/audit/preview`, {
    method: 'POST'
});
export const runAuditReport = (bookId, payload, init) => apiFetch(`/books/${bookId}/reports/audit`, {
    method: 'POST',
    body: JSON.stringify(payload ?? {}),
    signal: init?.signal
});
export const getContinuityPreview = (bookId) => apiFetch(`/books/${bookId}/reports/continuity-check/preview`, {
    method: 'POST'
});
export const runContinuityCheck = (bookId, payload, init) => apiFetch(`/books/${bookId}/reports/continuity-check`, {
    method: 'POST',
    body: JSON.stringify(payload ?? {}),
    signal: init?.signal
});
export const getHypePreview = (bookId) => apiFetch(`/books/${bookId}/reports/hype-check/preview`, {
    method: 'POST'
});
export const runHypeCheck = (bookId, payload, init) => apiFetch(`/books/${bookId}/reports/hype-check`, {
    method: 'POST',
    body: JSON.stringify(payload ?? {}),
    signal: init?.signal
});
export const cancelWorkflowRun = (bookId, runId) => apiFetch(`/books/${bookId}/workflows/${runId}/cancel`, {
    method: 'POST'
});
export const getPostwriteSuggestions = (bookId, payload) => apiFetch(`/books/${bookId}/reports/postwrite-suggestions`, {
    method: 'POST',
    body: JSON.stringify(payload ?? {})
});
export const applyPostwriteSuggestion = (bookId, payload) => apiFetch(`/books/${bookId}/reports/postwrite-suggestions/apply`, {
    method: 'POST',
    body: JSON.stringify(payload)
});
export const rejectPostwriteSuggestion = (bookId, payload) => apiFetch(`/books/${bookId}/reports/postwrite-suggestions/reject`, {
    method: 'POST',
    body: JSON.stringify(payload)
});
export const previewImport = (bookId, sourcePath) => apiFetch(`/books/${bookId}/import/preview`, {
    method: 'POST',
    body: JSON.stringify({ sourcePath })
});
export const applyImport = (bookId, payload) => apiFetch(`/books/${bookId}/import/apply`, {
    method: 'POST',
    body: JSON.stringify(payload)
});
export const exportChapter = (bookId, chapterId) => apiFetch(`/books/${bookId}/export/chapter`, {
    method: 'POST',
    body: JSON.stringify({ chapterId })
});
export const exportBook = (bookId) => apiFetch(`/books/${bookId}/export/book`, {
    method: 'POST'
});
