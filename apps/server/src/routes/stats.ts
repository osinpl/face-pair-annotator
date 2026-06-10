import { Router } from 'express';
import { prisma } from '../db';
import { authMiddleware } from '../auth';
import { asyncHandler } from '../http';
import { ASSIGNMENT_STATUSES } from '@fpa/shared';
import type { AssignmentStatus, StatsDTO } from '@fpa/shared';
import { computeStatsAnalytics } from '../analytics';

/** Effective labeling duration: stored value or wall time between created/updated. */
function effectiveDurationMs(a: {
  durationMs: number | null;
  createdAt: Date;
  updatedAt: Date;
}): number | null {
  if (a.durationMs != null && a.durationMs > 0) return a.durationMs;
  const wall = a.updatedAt.getTime() - a.createdAt.getTime();
  return wall > 0 ? wall : null;
}

export const statsRouter = Router();

statsRouter.use(authMiddleware);

statsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const [totalPairs, grouped, myCompleted, myPending, myAnnotations, teamAnnotations] =
      await Promise.all([
        prisma.pair.count(),
        prisma.assignment.groupBy({ by: ['status'], _count: { _all: true } }),
        prisma.assignment.count({ where: { userId, status: 'APPROVED' } }),
        prisma.assignment.count({
          where: { userId, status: { in: ['PENDING', 'IN_PROGRESS', 'REJECTED'] } },
        }),
        prisma.annotation.findMany({
          where: {
            authorId: userId,
            status: { in: ['SUBMITTED', 'IN_REVIEW', 'APPROVED'] },
          },
          select: { durationMs: true, createdAt: true, updatedAt: true },
        }),
        prisma.annotation.findMany({
          where: { status: 'APPROVED' },
          select: { durationMs: true, createdAt: true, updatedAt: true },
        }),
      ]);

    const avgOf = (rows: typeof myAnnotations) => {
      const durations = rows
        .map(effectiveDurationMs)
        .filter((d): d is number => d != null && d > 0);
      if (durations.length === 0) return { avg: null as number | null, count: 0 };
      return {
        avg: Math.round(durations.reduce((a, b) => a + b, 0) / durations.length),
        count: durations.length,
      };
    };

    const mine = avgOf(myAnnotations);
    const team = avgOf(teamAnnotations);

    const byStatus = Object.fromEntries(
      ASSIGNMENT_STATUSES.map((s) => [s, 0]),
    ) as Record<AssignmentStatus, number>;
    for (const g of grouped) {
      byStatus[g.status as AssignmentStatus] = g._count._all;
    }

    const stats: StatsDTO = {
      totalPairs,
      byStatus,
      myCompleted,
      myPending,
      avgDurationMs: mine.avg,
      teamAvgDurationMs: team.avg,
      annotationsWithDuration: team.count,
    };
    res.json(stats);
  }),
);

statsRouter.get(
  '/analytics',
  asyncHandler(async (req, res) => {
    const datasetId =
      typeof req.query.datasetId === 'string' && req.query.datasetId.length > 0
        ? req.query.datasetId
        : undefined;
    res.json(await computeStatsAnalytics(datasetId));
  }),
);
