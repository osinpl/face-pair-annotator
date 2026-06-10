import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

const fpaRoot = process.env.FPA_ROOT
  ? path.resolve(process.env.FPA_ROOT)
  : path.resolve(__dirname, '..', '..', '..');

const serverRoot = path.join(fpaRoot, 'apps', 'server');
const repoRoot = fpaRoot;

dotenv.config({ path: path.join(serverRoot, '.env') });
dotenv.config({ path: path.join(fpaRoot, '.env') });

function resolveFromServer(p: string): string {
  return path.isAbsolute(p) ? p : path.resolve(serverRoot, p);
}

function resolveFromRepo(p: string): string {
  return path.isAbsolute(p) ? p : path.resolve(repoRoot, p);
}

// Canonical image store — always under apps/server (not repo-root ./data/images).
function resolveDataDir(): string {
  const canonical = path.resolve(serverRoot, 'data', 'images');
  const fromEnv = process.env.DATA_DIR?.trim();
  const isProduction =
    process.env.NODE_ENV === 'production' || process.env.FPA_SKIP_POSTINSTALL === '1';

  if (isProduction) {
    if (fromEnv && path.resolve(resolveFromServer(fromEnv)) !== canonical) {
      // eslint-disable-next-line no-console
      console.warn(
        `[fpa] Ignoruję DATA_DIR z panelu hostingu (${fromEnv}) — używam ${canonical}`,
      );
    }
    return canonical;
  }

  return path.resolve(fromEnv ? resolveFromServer(fromEnv) : canonical);
}

function resolveWebDist(): string {
  const candidates = [
    path.join(repoRoot, 'dist'),
    path.join(repoRoot, 'apps', 'web', 'dist'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) return dir;
  }
  return candidates[0];
}

export const config = {
  port: Number(process.env.PORT) || 3000,
  jwtSecret: process.env.JWT_SECRET ?? 'dev-secret-change-me',
  dataDir: resolveDataDir(),
  taskSchemaPath: process.env.TASK_SCHEMA_PATH
    ? resolveFromServer(process.env.TASK_SCHEMA_PATH)
    : resolveFromRepo('config/task-schema.json'),
  webDist: resolveWebDist(),
  serverRoot,
  repoRoot,
  fpaRoot,
};
