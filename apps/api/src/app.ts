import Fastify from 'fastify';
import cors from '@fastify/cors';
import { booksRoutes } from './routes/books.routes.js';
import { workbenchRoutes } from './routes/workbench.routes.js';
import { modelsRoutes } from './routes/models.routes.js';
import { workflowsRoutes } from './routes/workflows.routes.js';
import { promptsRoutes } from './routes/prompts.routes.js';
import { reportsRoutes } from './routes/reports.routes.js';
import { exportRoutes } from './routes/export.routes.js';
import { importRoutes } from './routes/import.routes.js';
import { commandsRoutes } from './routes/commands.routes.js';

export const buildApp = () => {
  const app = Fastify({ logger: true });

  app.register(cors, { origin: true });

  app.get('/api/health', async () => ({ ok: true }));
  app.register(booksRoutes, { prefix: '/api' });
  app.register(workbenchRoutes, { prefix: '/api' });
  app.register(modelsRoutes, { prefix: '/api' });
  app.register(workflowsRoutes, { prefix: '/api' });
  app.register(promptsRoutes, { prefix: '/api' });
  app.register(reportsRoutes, { prefix: '/api' });
  app.register(exportRoutes, { prefix: '/api' });
  app.register(importRoutes, { prefix: '/api' });
  app.register(commandsRoutes, { prefix: '/api' });

  return app;
};
