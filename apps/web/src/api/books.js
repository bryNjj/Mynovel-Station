import { apiFetch } from './client';
export const listBooks = () => apiFetch('/books');
export const createBook = (payload) => apiFetch('/books', {
    method: 'POST',
    body: JSON.stringify(payload)
});
export const getDashboard = (bookId) => apiFetch(`/books/${bookId}/dashboard`);
