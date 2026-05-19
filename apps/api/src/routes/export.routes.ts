import type { FastifyPluginAsync } from 'fastify';
import path from 'node:path';
import { BookRepository } from '../storage/book.repository.js';
import { paths, writeText } from '../storage/file-store.js';

const repo = new BookRepository();

export const exportRoutes: FastifyPluginAsync = async (app) => {
  app.post('/books/:bookId/export/chapter', async (request) => {
    const { bookId } = request.params as { bookId: string };
    const body = request.body as { chapterId: string };
    const chapter = await repo.getChapterById(bookId, body.chapterId);
    if (!chapter) {
      throw new Error('章节不存在');
    }
    const content = await repo.getChapterContent(bookId, chapter.fileName);
    const fileName = `${chapter.id}.md`;
    await writeText(path.join(paths.booksDir, bookId, 'export', fileName), content);
    return { fileName, content };
  });

  app.post('/books/:bookId/export/book', async (request) => {
    const { bookId } = request.params as { bookId: string };
    const [meta, chapters] = await Promise.all([repo.getBookMeta(bookId), repo.getChapterIndex(bookId)]);
    const parts = [`# ${meta.title}`, '', meta.description, ''];
    for (const chapter of chapters) {
      const content = await repo.getChapterContent(bookId, chapter.fileName);
      parts.push(`## ${chapter.title}`, '', content, '');
    }
    const merged = parts.join('\n');
    await writeText(path.join(paths.booksDir, bookId, 'export', 'book.md'), merged);
    return { fileName: 'book.md', content: merged };
  });
};
