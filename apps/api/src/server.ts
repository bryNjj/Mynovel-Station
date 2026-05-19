import { buildApp } from './app.js';
import { ensureBaseDataDirs } from './storage/file-store.js';

const start = async () => {
  await ensureBaseDataDirs();
  const app = buildApp();
  await app.listen({ port: 3001, host: '0.0.0.0' });
};

start().catch((error) => {
  console.error(error);
  process.exit(1);
});
