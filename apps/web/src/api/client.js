export async function apiFetch(path, init) {
    const hasBody = init?.body !== undefined && init?.body !== null;
    const response = await fetch(`/api${path}`, {
        ...init,
        headers: {
            ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
            ...(init?.headers ?? {})
        }
    });
    if (!response.ok) {
        const text = await response.text();
        throw new Error(text || `请求失败: ${response.status}`);
    }
    return response.json();
}
export const createApiEventSource = (path) => new EventSource(`/api${path}`);
