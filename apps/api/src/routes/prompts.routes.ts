import type { FastifyPluginAsync } from 'fastify';
import { BookRepository } from '../storage/book.repository.js';
import { PromptTemplateService } from '../services/prompt-template.service.js';
import type { PromptTemplateUpdateInput } from '../domain/types.js';

const repo = new BookRepository();
const service = new PromptTemplateService(repo);

export const promptsRoutes: FastifyPluginAsync = async (app) => {
  app.get('/books/:bookId/prompts/templates', async (request) => {
    const { bookId } = request.params as { bookId: string };
    return service.list(bookId);
  });

  app.put('/books/:bookId/prompts/templates', async (request) => {
    const { bookId } = request.params as { bookId: string };
    const body = request.body as PromptTemplateUpdateInput;
    await service.update(bookId, body.templates);
    return { ok: true };
  });

  app.post('/books/:bookId/prompts/templates/reset', async (request) => {
    const { bookId } = request.params as { bookId: string };
    return service.reset(bookId);
  });
};
