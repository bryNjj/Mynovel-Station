import type { FastifyPluginAsync } from 'fastify';
import { BookRepository } from '../storage/book.repository.js';
import { ModelRepository } from '../storage/model.repository.js';
import { ContextBuilderService } from '../services/context-builder.service.js';
import { GenerateWorkflowService } from '../services/generate-workflow.service.js';
import { ModelService } from '../services/model.service.js';
import { PreflightService } from '../services/preflight.service.js';
import { ReportService } from '../services/report.service.js';
import { workflowRuns } from '../services/workflow-run.service.js';
import { WorkbenchService } from '../services/workbench.service.js';

const bookRepo = new BookRepository();
const modelRepo = new ModelRepository();
const modelService = new ModelService(modelRepo);
const preflightService = new PreflightService(bookRepo, modelService);
const contextBuilder = new ContextBuilderService(bookRepo, modelService, preflightService);
const workbenchService = new WorkbenchService(bookRepo);
const reportService = new ReportService(bookRepo, modelService, contextBuilder);
const generateWorkflow = new GenerateWorkflowService(bookRepo, modelService, contextBuilder, workbenchService, reportService);

export const workflowsRoutes: FastifyPluginAsync = async (app) => {
  app.post('/books/:bookId/workflows/generate/preview', async (request) => {
    const { bookId } = request.params as { bookId: string };
    const body = (request.body as { requestedTargetWords?: number } | undefined) ?? {};
    return contextBuilder.buildGeneratePreview(bookId, { requestedTargetWords: body.requestedTargetWords });
  });

  app.post('/books/:bookId/workflows/generate', async (request) => {
    const { bookId } = request.params as { bookId: string };
    const body = (request.body as { userCommand?: string; requestedTitle?: string; requestedTargetWords?: number } | undefined) ?? {};
    return generateWorkflow.generateNextChapter(bookId, body);
  });

  app.post('/books/:bookId/workflows/rewrite/preview', async (request) => {
    const { bookId } = request.params as { bookId: string };
    return contextBuilder.buildRewritePreview(bookId);
  });

  app.post('/books/:bookId/workflows/rewrite', async (request) => {
    const { bookId } = request.params as { bookId: string };
    const body = (request.body as { userCommand?: string } | undefined) ?? {};
    return generateWorkflow.rewriteChapter(bookId, body);
  });

  app.post('/books/:bookId/workflows/polish/preview', async (request) => {
    const { bookId } = request.params as { bookId: string };
    return contextBuilder.buildPolishPreview(bookId);
  });

  app.post('/books/:bookId/workflows/polish', async (request) => {
    const { bookId } = request.params as { bookId: string };
    const body = (request.body as { userCommand?: string } | undefined) ?? {};
    return generateWorkflow.polishChapter(bookId, body);
  });

  app.post('/books/:bookId/workflows/:runId/cancel', async (request, reply) => {
    try {
      const { bookId, runId } = request.params as { bookId: string; runId: string };
      return await workflowRuns.cancelRun(bookId, runId);
    } catch (error) {
      return reply.code(404).send({ message: error instanceof Error ? error.message : '终止工作流失败' });
    }
  });
};
