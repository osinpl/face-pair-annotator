import { Router } from 'express';
import { prisma } from '../db';
import { authMiddleware } from '../auth';
import { asyncHandler } from '../http';
import { toAssignmentDTO } from '../mappers';
import type { AssignmentStatus } from '@fpa/shared';

export const assignmentsRouter = Router();

assignmentsRouter.use(authMiddleware);

// Work queue for the current annotator.
assignmentsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const status = req.query.status as AssignmentStatus | undefined;
    const datasetId = req.query.datasetId as string | undefined;
    const assignments = await prisma.assignment.findMany({
      where: {
        userId: req.user!.id,
        ...(status ? { status } : {}),
        ...(datasetId ? { pair: { datasetId } } : {}),
      },
      include: { pair: true },
      orderBy: [{ status: 'asc' }, { pair: { order: 'asc' } }],
    });

    // Attach the current annotation (if any) for each pair by this author.
    const pairIds = assignments.map((a) => a.pairId);
    const annotations = await prisma.annotation.findMany({
      where: { pairId: { in: pairIds }, authorId: req.user!.id },
      include: { regions: true },
    });
    const byPair = new Map(annotations.map((a) => [a.pairId, a]));

    res.json(
      assignments.map((a) => toAssignmentDTO(a, byPair.get(a.pairId) ?? null)),
    );
  }),
);

// Grab the next pair from the current user's own assignments only.
assignmentsRouter.post(
  '/auto',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const datasetId = req.query.datasetId as string | undefined;

    const assignment = await prisma.assignment.findFirst({
      where: {
        userId,
        status: { in: ['PENDING', 'IN_PROGRESS', 'REJECTED'] },
        ...(datasetId ? { pair: { datasetId } } : {}),
      },
      include: { pair: true },
      orderBy: [{ status: 'asc' }, { pair: { order: 'asc' } }],
    });

    if (!assignment) {
      res.json(null);
      return;
    }

    const annotation = await prisma.annotation.findUnique({
      where: { pairId_authorId: { pairId: assignment.pairId, authorId: userId } },
      include: { regions: true },
    });
    res.json(toAssignmentDTO(assignment, annotation));
  }),
);
