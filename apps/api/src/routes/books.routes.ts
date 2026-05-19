import type { FastifyPluginAsync } from 'fastify';
import { createBookSchema } from '../domain/schemas.js';
import { BookRepository } from '../storage/book.repository.js';
import { BookService } from '../services/book.service.js';

const repo = new BookRepository();
const service = new BookService(repo);

export const booksRoutes: FastifyPluginAsync = async (app) => {
  app.get('/books', async () => service.listBooks());

  app.post('/books', async (request, reply) => {
    const parsed = createBookSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ message: '请求参数不合法', issues: parsed.error.flatten() });
    }

    const book = await service.createBook(parsed.data);
    return reply.code(201).send(book);
  });

  app.get('/books/:bookId', async (request) => {
    const { bookId } = request.params as { bookId: string };
    return service.getBookMeta(bookId);
  });

  app.get('/books/:bookId/dashboard', async (request) => {
    const { bookId } = request.params as { bookId: string };
    return service.getDashboard(bookId);
  });
};
