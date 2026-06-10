import { PrismaClient } from '@prisma/client';
import { OperationTimeoutError, withTimeout } from './timing';

const globalForPrisma = globalThis as unknown as { __prisma?: PrismaClient };

export const prisma =
  globalForPrisma.__prisma ??
  new PrismaClient({
    log:
      process.env.NODE_ENV === 'development'
        ? ['query', 'error', 'warn']
        : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__prisma = prisma;
}

let dbInitPromise: Promise<void> | null = null;
let dbReady = false;

export function isDbReady(): boolean {
  return dbReady;
}

const DB_CONNECT_TIMEOUT_MS = 15_000;

export function initDb(): Promise<void> {
  if (!dbInitPromise) {
    dbInitPromise = (async () => {
      // eslint-disable-next-line no-console
      console.log('[fpa] db: connecting…');
      await withTimeout(prisma.$queryRawUnsafe('SELECT 1'), DB_CONNECT_TIMEOUT_MS, 'db:probe');
      dbReady = true;
      // eslint-disable-next-line no-console
      console.log('[fpa] db: connected');
    })().catch((err) => {
      dbInitPromise = null;
      dbReady = false;
      if (err instanceof OperationTimeoutError) {
        // eslint-disable-next-line no-console
        console.error(`[fpa] db: init timed out at ${err.label}`);
      } else {
        // eslint-disable-next-line no-console
        console.error('[fpa] db: init failed', err);
      }
      throw err;
    });
  }
  return dbInitPromise;
}
