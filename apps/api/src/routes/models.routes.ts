import type { FastifyPluginAsync } from 'fastify';
import { ModelRepository } from '../storage/model.repository.js';
import { ModelService } from '../services/model.service.js';

const repo = new ModelRepository();
const service = new ModelService(repo);

export const modelsRoutes: FastifyPluginAsync = async (app) => {
  app.get('/models/providers', async () => service.listProviders());
  app.get('/models/default', async () => service.getDefaultSelection());

  app.post('/models/providers', async (request) => {
    const body = request.body as { name: string; apiBase: string; apiKey: string };
    return service.addProvider(body);
  });

  app.post('/models/providers/probe', async (request) => {
    const body = request.body as { apiBase: string; apiKey: string };
    return service.probeProvider(body);
  });

  app.post('/models/providers/:providerId/refresh', async (request) => {
    const { providerId } = request.params as { providerId: string };
    return service.refreshProvider(providerId);
  });

  app.put('/models/providers/:providerId/select', async (request) => {
    const { providerId } = request.params as { providerId: string };
    const body = request.body as { modelId: string };
    return service.setSelectedModel(providerId, body.modelId);
  });

  app.put('/models/default', async (request) => {
    const body = request.body as { providerId: string; modelId: string };
    await service.setDefaultSelection(body);
    return { ok: true };
  });
};
