import { z } from 'zod';

export const createBookSchema = z.object({
  title: z.string().min(1, '书名不能为空'),
  genre: z.string().min(1, '类型不能为空'),
  plannedChapters: z.coerce.number().int().positive(),
  targetWordsPerChapter: z.coerce.number().int().positive(),
  description: z.string().min(1, '简介不能为空')
});

export type CreateBookSchema = z.infer<typeof createBookSchema>;

export const importPreviewSchema = z.object({
  sourcePath: z.string().min(1, '导入路径不能为空')
});

export const importApplySchema = z.object({
  sourcePath: z.string().min(1, '导入路径不能为空'),
  items: z.array(
    z.object({
      id: z.string().min(1),
      targetType: z.enum(['characters', 'plotThreads', 'status', 'world', 'rules', 'outline', 'summary']),
      content: z.string()
    })
  )
});

export const commandParseSchema = z.object({
  command: z.string().min(1, '命令不能为空')
});

export const commandExecuteSchema = z.object({
  command: z.string().min(1, '命令不能为空'),
  chapterId: z.string().min(1).optional(),
  currentChapter: z
    .object({
      title: z.string().optional(),
      content: z.string().optional()
    })
    .optional(),
  options: z
    .object({
      previewMode: z.boolean().optional()
    })
    .optional()
});

export type ImportPreviewSchema = z.infer<typeof importPreviewSchema>;
export type ImportApplySchema = z.infer<typeof importApplySchema>;
export type CommandParseSchema = z.infer<typeof commandParseSchema>;
export type CommandExecuteSchema = z.infer<typeof commandExecuteSchema>;
