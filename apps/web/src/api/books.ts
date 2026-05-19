import type { BookMeta, CreateBookInput, DashboardSummary } from '@mynovel/shared/types';
import { apiFetch } from './client';

export const listBooks = () => apiFetch<BookMeta[]>('/books');

export const createBook = (payload: CreateBookInput) =>
  apiFetch<BookMeta>('/books', {
    method: 'POST',
    body: JSON.stringify(payload)
  });

export const getDashboard = (bookId: string) => apiFetch<DashboardSummary>(`/books/${bookId}/dashboard`);
