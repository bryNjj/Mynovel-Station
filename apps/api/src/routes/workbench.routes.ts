import type { FastifyPluginAsync } from 'fastify';
import { BookRepository } from '../storage/book.repository.js';
import { workflowEvents } from '../services/workflow-events.service.js';
import { WorkbenchService } from '../services/workbench.service.js';

const repo = new BookRepository();
const service = new WorkbenchService(repo);

export const workbenchRoutes: FastifyPluginAsync = async (app) => {
  app.get('/books/:bookId/workbench', async (request) => {
    const { bookId } = request.params as { bookId: string };
    return service.getWorkbenchData(bookId);
  });

  app.get('/books/:bookId/workbench/events', async (request, reply) => {
    const { bookId } = request.params as { bookId: string };

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive'
    });

    const unsubscribe = workflowEvents.subscribe(bookId, reply.raw);
    workflowEvents.heartbeat(bookId, reply.raw);
    const interval = setInterval(() => workflowEvents.heartbeat(bookId, reply.raw), 15000);

    request.raw.on('close', () => {
      clearInterval(interval);
      unsubscribe();
    });

    return reply.hijack();
  });

  app.get('/books/:bookId/chapters/:chapterId', async (request, reply) => {
    try {
      const { bookId, chapterId } = request.params as { bookId: string; chapterId: string };
      return await service.getChapterDetail(bookId, chapterId);
    } catch (error) {
      return reply.code(404).send({ message: error instanceof Error ? error.message : '章节不存在' });
    }
  });

  app.post('/books/:bookId/chapters', async (request) => {
    const { bookId } = request.params as { bookId: string };
    const body = (request.body as { title?: string } | undefined) ?? {};
    return service.createChapter(bookId, body.title);
  });

  app.get('/books/:bookId/chapters/:chapterId/versions', async (request) => {
    const { bookId, chapterId } = request.params as { bookId: string; chapterId: string };
    return service.listChapterVersions(bookId, chapterId);
  });

  app.get('/books/:bookId/chapters/:chapterId/versions/:versionId', async (request, reply) => {
    try {
      const { bookId, chapterId, versionId } = request.params as { bookId: string; chapterId: string; versionId: string };
      return await service.getChapterVersionDetail(bookId, chapterId, versionId);
    } catch (error) {
      return reply.code(404).send({ message: error instanceof Error ? error.message : '版本不存在' });
    }
  });

  app.post('/books/:bookId/chapters/:chapterId/restore-version', async (request, reply) => {
    try {
      const { bookId, chapterId } = request.params as { bookId: string; chapterId: string };
      const body = request.body as { versionId: string };
      return await service.restoreChapterVersion(bookId, chapterId, body.versionId);
    } catch (error) {
      return reply.code(404).send({ message: error instanceof Error ? error.message : '恢复版本失败' });
    }
  });

  app.put('/books/:bookId/chapters/:chapterId', async (request, reply) => {
    try {
      const { bookId, chapterId } = request.params as { bookId: string; chapterId: string };
      const body = request.body as { title?: string; content: string };
      return await service.saveChapter(bookId, chapterId, body.content, body.title);
    } catch (error) {
      return reply.code(404).send({ message: error instanceof Error ? error.message : '章节不存在' });
    }
  });

  app.delete('/books/:bookId/chapters/:chapterId', async (request, reply) => {
    try {
      const { bookId, chapterId } = request.params as { bookId: string; chapterId: string };
      return await service.deleteChapter(bookId, chapterId);
    } catch (error) {
      return reply.code(404).send({ message: error instanceof Error ? error.message : '删除章节失败' });
    }
  });

  app.put('/books/:bookId/cards/characters', async (request) => {
    const { bookId } = request.params as { bookId: string };
    const body = request.body as { characters: [] };
    await service.saveCharacters(bookId, body.characters);
    return { ok: true };
  });

  app.put('/books/:bookId/cards/plot-threads', async (request) => {
    const { bookId } = request.params as { bookId: string };
    const body = request.body as { plotThreads: [] };
    await service.savePlotThreads(bookId, body.plotThreads);
    return { ok: true };
  });

  app.put('/books/:bookId/cards/chapter-goals', async (request) => {
    const { bookId } = request.params as { bookId: string };
    const body = request.body as { chapterGoals: [] };
    await service.saveChapterGoals(bookId, body.chapterGoals);
    return { ok: true };
  });

  app.put('/books/:bookId/cards/:name', async (request, reply) => {
    const { bookId, name } = request.params as { bookId: string; name: string };
    if (!['status', 'world', 'rules', 'outline', 'summary'].includes(name)) {
      return reply.code(400).send({ message: '未知资料类型' });
    }

    const body = request.body as { content: string };
    await service.saveMarkdownCard(bookId, name as 'status' | 'world' | 'rules' | 'outline' | 'summary', body.content);
    return { ok: true };
  });
};
