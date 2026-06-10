import { Router } from 'express';
import { prisma } from '../db';
import { authMiddleware } from '../auth';
import { asyncHandler, HttpError } from '../http';
import { toPairDTO, toAnnotationDTO } from '../mappers';

export const pairsRouter = Router();

pairsRouter.use(authMiddleware);

// Pair details + the current user's annotation (if any).
pairsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const pair = await prisma.pair.findUnique({ where: { id: req.params.id } });
    if (!pair) throw new HttpError(404, 'Para nie istnieje.');
    const annotation = await prisma.annotation.findUnique({
      where: { pairId_authorId: { pairId: pair.id, authorId: req.user!.id } },
      include: { regions: true },
    });
    res.json({
      pair: toPairDTO(pair),
      annotation: annotation ? toAnnotationDTO(annotation) : null,
    });
  }),
);
