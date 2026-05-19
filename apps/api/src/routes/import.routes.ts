import type { FastifyPluginAsync } from 'fastify';
import { importApplySchema, importPreviewSchema } from '../domain/schemas.js';
import { BookRepository } from '../storage/book.repository.js';
import { ImportService } from '../services/import.service.js';

const repo = new BookRepository();
const service = new ImportService(repo);

export const importRoutes: FastifyPluginAsync = async (app) => {
  app.post('/books/:bookId/import/preview', async (request) => {
    const body = importPreviewSchema.parse(request.body ?? {});
    return service.previewImport(body.sourcePath);
  });

  app.post('/books/:bookId/import/apply', async (request) => {
    const { bookId } = request.params as { bookId: string };
    const body = importApplySchema.parse(request.body ?? {});
    return service.applyImport(bookId, body);
  });
};
