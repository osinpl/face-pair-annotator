import { Router } from 'express';
import path from 'node:path';
import { prisma } from '../db';
import { asyncHandler } from '../http';
import { OperationTimeoutError, withTimeout } from '../timing';

export const healthRouter = Router();

function safeDatabasePath(): string | null {
  const url = process.env.DATABASE_URL?.trim();
  if (!url?.startsWith('file:')) return null;
  const raw = url.slice('file:'.length);
  try {
    return path.resolve(raw);
  } catch {
    return raw;
  }
}

healthRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    let dbReachable = false;
    let userCount = 0;
    let dbError: string | undefined;

    try {
      userCount = await withTimeout(prisma.user.count(), 5_000, 'health:userCount');
      dbReachable = true;
    } catch (err) {
      dbError = err instanceof OperationTimeoutError ? err.message : (err as Error).message;
      // eslint-disable-next-line no-console
      console.error('[fpa] health: db check failed', err);
    }

    res.json({
      ok: true,
      dbReachable,
      userCount,
      nodeEnv: process.env.NODE_ENV ?? null,
      databasePath: safeDatabasePath(),
      dbError,
      timestamp: new Date().toISOString(),
    });
  }),
);
