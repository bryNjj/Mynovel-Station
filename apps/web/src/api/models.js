import { apiFetch } from './client';
export const listProviders = () => apiFetch('/models/providers');
export const getDefaultModel = () => apiFetch('/models/default');
export const probeProvider = (payload) => apiFetch('/models/providers/probe', {
    method: 'POST',
    body: JSON.stringify(payload)
});
export const createProvider = (payload) => apiFetch('/models/providers', {
    method: 'POST',
    body: JSON.stringify(payload)
});
export const refreshProvider = (providerId) => apiFetch(`/models/providers/${providerId}/refresh`, {
    method: 'POST'
});
export const selectProviderModel = (providerId, modelId) => apiFetch(`/models/providers/${providerId}/select`, {
    method: 'PUT',
    body: JSON.stringify({ modelId })
});
export const setDefaultModel = (payload) => apiFetch('/models/default', {
    method: 'PUT',
    body: JSON.stringify(payload)
});
