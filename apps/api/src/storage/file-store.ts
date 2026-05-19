import path from 'node:path';
import fs from 'fs-extra';

const rootDir = path.resolve(process.cwd());
const dataDir = path.join(rootDir, 'data');

export const paths = {
  rootDir,
  dataDir,
  booksDir: path.join(dataDir, 'books'),
  modelsDir: path.join(dataDir, 'models')
};

export const ensureBaseDataDirs = async (): Promise<void> => {
  await fs.ensureDir(paths.booksDir);
  await fs.ensureDir(paths.modelsDir);
  await ensureJsonFile(path.join(paths.modelsDir, 'providers.json'), []);
  await ensureJsonFile(path.join(paths.modelsDir, 'default.json'), null);
};

export const ensureJsonFile = async <T>(filePath: string, defaultValue: T): Promise<void> => {
  const exists = await fs.pathExists(filePath);
  if (!exists) {
    await fs.ensureDir(path.dirname(filePath));
    await fs.writeJson(filePath, defaultValue, { spaces: 2 });
  }
};

export const ensureTextFile = async (filePath: string, defaultValue = ''): Promise<void> => {
  const exists = await fs.pathExists(filePath);
  if (!exists) {
    await fs.ensureDir(path.dirname(filePath));
    await fs.writeFile(filePath, defaultValue, 'utf8');
  }
};

export const readJson = async <T>(filePath: string): Promise<T> => fs.readJson(filePath) as Promise<T>;

export const writeJson = async <T>(filePath: string, value: T): Promise<void> => {
  await fs.ensureDir(path.dirname(filePath));
  await fs.writeJson(filePath, value, { spaces: 2 });
};

export const readText = async (filePath: string): Promise<string> => {
  const exists = await fs.pathExists(filePath);
  if (!exists) {
    return '';
  }
  return fs.readFile(filePath, 'utf8');
};

export const writeText = async (filePath: string, value: string): Promise<void> => {
  await fs.ensureDir(path.dirname(filePath));
  await fs.writeFile(filePath, value, 'utf8');
};
