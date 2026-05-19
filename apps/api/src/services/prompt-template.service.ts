import { createDefaultTemplates } from '../utils/default-templates.js';
import type { PromptTemplate } from '../domain/types.js';
import { BookRepository } from '../storage/book.repository.js';
import { writeJson } from '../storage/file-store.js';
import path from 'node:path';
import { paths } from '../storage/file-store.js';

export class PromptTemplateService {
  constructor(private readonly books: BookRepository) {}

  list(bookId: string): Promise<PromptTemplate[]> {
    return this.books.getTemplates(bookId);
  }

  async update(bookId: string, templates: PromptTemplate[]): Promise<void> {
    await writeJson(path.join(paths.booksDir, bookId, 'prompts', 'templates.json'), templates);
  }

  async reset(bookId: string): Promise<PromptTemplate[]> {
    const templates = createDefaultTemplates();
    await this.update(bookId, templates);
    return templates;
  }
}
