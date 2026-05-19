import { nanoid } from 'nanoid';
import type { DefaultModelSelection, ModelProvider } from '../domain/types.js';
import { ModelRepository } from '../storage/model.repository.js';

const normalizeApiBase = (value: string) => value.trim().replace(/\/+$/g, '');

const candidateModelUrls = (apiBase: string) => {
  const normalized = normalizeApiBase(apiBase);
  if (normalized.endsWith('/v1')) {
    return [`${normalized}/models`, normalized.replace(/\/v1$/, '/models')];
  }
  return [`${normalized}/v1/models`, `${normalized}/models`];
};

export class ModelService {
  constructor(private readonly repo: ModelRepository) {}

  listProviders(): Promise<ModelProvider[]> {
    return this.repo.listProviders();
  }

  getDefaultSelection(): Promise<DefaultModelSelection | null> {
    return this.repo.getDefaultSelection();
  }

  async addProvider(input: { name: string; apiBase: string; apiKey: string }): Promise<ModelProvider> {
    const providers = await this.repo.listProviders();
    const provider: ModelProvider = {
      id: `provider-${nanoid(8)}`,
      name: input.name.trim(),
      apiBase: normalizeApiBase(input.apiBase),
      apiKey: input.apiKey.trim(),
      detectedModels: []
    };
    await this.repo.saveProviders([...providers, provider]);
    return provider;
  }

  async probeProvider(input: { apiBase: string; apiKey: string }): Promise<{ resolvedUrl: string; models: string[] }> {
    const errors: string[] = [];

    for (const url of candidateModelUrls(input.apiBase)) {
      try {
        const response = await fetch(url, {
          headers: {
            Authorization: `Bearer ${input.apiKey.trim()}`
          }
        });
        if (!response.ok) {
          errors.push(`${url} -> ${response.status}`);
          continue;
        }
        const data = (await response.json()) as { data?: Array<{ id?: string }> };
        const models = (data.data ?? []).map((item) => item.id).filter((item): item is string => Boolean(item));
        return { resolvedUrl: url, models };
      } catch (error) {
        errors.push(`${url} -> ${error instanceof Error ? error.message : '探测失败'}`);
      }
    }

    throw new Error(errors.join(' | ') || '模型探测失败');
  }

  async refreshProvider(providerId: string): Promise<ModelProvider> {
    const providers = await this.repo.listProviders();
    const provider = providers.find((item) => item.id === providerId);
    if (!provider) {
      throw new Error('模型配置不存在');
    }

    const result = await this.probeProvider({ apiBase: provider.apiBase, apiKey: provider.apiKey });
    const nextProvider: ModelProvider = {
      ...provider,
      apiBase: normalizeApiBase(result.resolvedUrl.replace(/\/(v1\/models|models)$/, '')),
      detectedModels: result.models,
      selectedModel: provider.selectedModel && result.models.includes(provider.selectedModel) ? provider.selectedModel : result.models[0],
      lastProbeAt: new Date().toISOString(),
      lastProbeStatus: 'success'
    };

    await this.repo.saveProviders(providers.map((item) => (item.id === providerId ? nextProvider : item)));
    return nextProvider;
  }

  async setSelectedModel(providerId: string, modelId: string): Promise<ModelProvider> {
    const providers = await this.repo.listProviders();
    const provider = providers.find((item) => item.id === providerId);
    if (!provider) {
      throw new Error('模型配置不存在');
    }

    const nextProvider = { ...provider, selectedModel: modelId };
    await this.repo.saveProviders(providers.map((item) => (item.id === providerId ? nextProvider : item)));
    return nextProvider;
  }

  async setDefaultSelection(selection: DefaultModelSelection): Promise<void> {
    await this.repo.saveDefaultSelection(selection);
  }

  async getResolvedDefaultModel(): Promise<{ provider: ModelProvider; modelId: string } | null> {
    const [providers, selection] = await Promise.all([this.repo.listProviders(), this.repo.getDefaultSelection()]);
    if (!selection) {
      return null;
    }

    const provider = providers.find((item) => item.id === selection.providerId);
    if (!provider) {
      return null;
    }

    return {
      provider,
      modelId: selection.modelId || provider.selectedModel || provider.detectedModels[0]
    };
  }
}
