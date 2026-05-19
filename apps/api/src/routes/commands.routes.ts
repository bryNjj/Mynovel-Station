import type { FastifyPluginAsync } from 'fastify';
import { commandExecuteSchema, commandParseSchema } from '../domain/schemas.js';
import { BookRepository } from '../storage/book.repository.js';
import { CommandExecutionService } from '../services/command-execution.service.js';
import { CommandParserService } from '../services/command-parser.service.js';
import { ContextBuilderService } from '../services/context-builder.service.js';
import { ChapterGoalService } from '../services/chapter-goal.service.js';
import { ModelRepository } from '../storage/model.repository.js';
import { ModelService } from '../services/model.service.js';
import { PreflightService } from '../services/preflight.service.js';
import { ReportService } from '../services/report.service.js';
import { WorkbenchService } from '../services/workbench.service.js';

const bookRepo = new BookRepository();
const modelRepo = new ModelRepository();
const modelService = new ModelService(modelRepo);
const parserService = new CommandParserService(bookRepo, modelService);
const preflightService = new PreflightService(bookRepo, modelService);
const contextBuilder = new ContextBuilderService(bookRepo, modelService, preflightService);
const workbenchService = new WorkbenchService(bookRepo);
const reportService = new ReportService(bookRepo, modelService, contextBuilder);
const chapterGoalService = new ChapterGoalService(bookRepo, modelService);
const executionService = new CommandExecutionService(bookRepo, parserService, contextBuilder, workbenchService, reportService, chapterGoalService);

export const commandsRoutes: FastifyPluginAsync = async (app) => {
  app.post('/books/:bookId/commands/parse', async (request, reply) => {
    const { bookId } = request.params as { bookId: string };
    const parsed = commandParseSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ message: '请求参数不合法', issues: parsed.error.flatten() });
    }

    return parserService.parse(bookId, parsed.data.command);
  });

  app.post('/books/:bookId/commands/execute', async (request, reply) => {
    const { bookId } = request.params as { bookId: string };
    const parsed = commandExecuteSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ message: '请求参数不合法', issues: parsed.error.flatten() });
    }

    return executionService.execute(bookId, parsed.data);
  });
};
