import type { FastifyPluginAsync } from 'fastify';
import type { PostwriteSuggestionApplyInput, PostwriteSuggestionRejectInput } from '../domain/types.js';
import { BookRepository } from '../storage/book.repository.js';
import { ModelRepository } from '../storage/model.repository.js';
import { ReportService } from '../services/report.service.js';
import { ContextBuilderService } from '../services/context-builder.service.js';
import { ModelService } from '../services/model.service.js';
import { PreflightService } from '../services/preflight.service.js';

const repo = new BookRepository();
const modelRepo = new ModelRepository();
const modelService = new ModelService(modelRepo);
const preflightService = new PreflightService(repo, modelService);
const contextBuilder = new ContextBuilderService(repo, modelService, preflightService);
const service = new ReportService(repo, modelService, contextBuilder);

export const reportsRoutes: FastifyPluginAsync = async (app) => {
  app.post('/books/:bookId/reports/audit/preview', async (request) => {
    const { bookId } = request.params as { bookId: string };
    return contextBuilder.buildAuditPreview(bookId);
  });

  app.post('/books/:bookId/reports/audit', async (request) => {
    const { bookId } = request.params as { bookId: string };
    const body = (request.body as { chapterId?: string } | undefined) ?? {};
    return service.auditChapter(bookId, body.chapterId);
  });

  app.post('/books/:bookId/reports/continuity-check/preview', async (request) => {
    const { bookId } = request.params as { bookId: string };
    return contextBuilder.buildContinuityPreview(bookId);
  });

  app.post('/books/:bookId/reports/continuity-check', async (request) => {
    const { bookId } = request.params as { bookId: string };
    const body = (request.body as { chapterId?: string } | undefined) ?? {};
    return service.continuityCheck(bookId, body.chapterId);
  });

  app.post('/books/:bookId/reports/hype-check/preview', async (request) => {
    const { bookId } = request.params as { bookId: string };
    return contextBuilder.buildHypePreview(bookId);
  });

  app.post('/books/:bookId/reports/hype-check', async (request) => {
    const { bookId } = request.params as { bookId: string };
    const body = (request.body as { chapterId?: string } | undefined) ?? {};
    return service.hypeCheck(bookId, body.chapterId);
  });

  app.post('/books/:bookId/reports/postwrite-suggestions', async (request) => {
    const { bookId } = request.params as { bookId: string };
    const body = (request.body as { chapterId?: string } | undefined) ?? {};
    return service.postwriteSuggestions(bookId, body.chapterId);
  });

  app.post('/books/:bookId/reports/postwrite-suggestions/apply', async (request) => {
    const { bookId } = request.params as { bookId: string };
    const body = (request.body as PostwriteSuggestionApplyInput | undefined) ?? ({} as PostwriteSuggestionApplyInput);
    return service.applyPostwriteSuggestion(bookId, body);
  });

  app.post('/books/:bookId/reports/postwrite-suggestions/reject', async (request) => {
    const { bookId } = request.params as { bookId: string };
    const body = (request.body as PostwriteSuggestionRejectInput | undefined) ?? ({} as PostwriteSuggestionRejectInput);
    return service.rejectPostwriteSuggestion(bookId, body);
  });
};
