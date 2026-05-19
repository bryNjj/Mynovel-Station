import type { DefaultModelSelection, ModelProvider } from '@mynovel/shared/types';
import { apiFetch } from './client';

export const listProviders = () => apiFetch<ModelProvider[]>('/models/providers');
export const getDefaultModel = () => apiFetch<DefaultModelSelection | null>('/models/default');

export const probeProvider = (payload: { apiBase: string; apiKey: string }) =>
  apiFetch<{ resolvedUrl: string; models: string[] }>('/models/providers/probe', {
    method: 'POST',
    body: JSON.stringify(payload)
  });

export const createProvider = (payload: { name: string; apiBase: string; apiKey: string }) =>
  apiFetch<ModelProvider>('/models/providers', {
    method: 'POST',
    body: JSON.stringify(payload)
  });

export const refreshProvider = (providerId: string) =>
  apiFetch<ModelProvider>(`/models/providers/${providerId}/refresh`, {
    method: 'POST'
  });

export const selectProviderModel = (providerId: string, modelId: string) =>
  apiFetch<ModelProvider>(`/models/providers/${providerId}/select`, {
    method: 'PUT',
    body: JSON.stringify({ modelId })
  });

export const setDefaultModel = (payload: DefaultModelSelection) =>
  apiFetch('/models/default', {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
