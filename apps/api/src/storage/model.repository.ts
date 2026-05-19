import path from 'node:path';
import type { DefaultModelSelection, ModelProvider } from '../domain/types.js';
import { paths, readJson, writeJson } from './file-store.js';

export class ModelRepository {
  private providersPath() {
    return path.join(paths.modelsDir, 'providers.json');
  }

  private defaultPath() {
    return path.join(paths.modelsDir, 'default.json');
  }

  async listProviders(): Promise<ModelProvider[]> {
    return readJson<ModelProvider[]>(this.providersPath());
  }

  async saveProviders(providers: ModelProvider[]): Promise<void> {
    await writeJson(this.providersPath(), providers);
  }

  async getDefaultSelection(): Promise<DefaultModelSelection | null> {
    return readJson<DefaultModelSelection | null>(this.defaultPath());
  }

  async saveDefaultSelection(selection: DefaultModelSelection | null): Promise<void> {
    await writeJson(this.defaultPath(), selection);
  }
}
