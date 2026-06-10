import { Router } from 'express';
import { prisma } from '../db';
import { authMiddleware, requireRole } from '../auth';
import { asyncHandler, HttpError } from '../http';
import { reviewSchema } from '../validation';
import { saveAnnotation } from '../annotationService';
import { toAnnotationDTO, toPairDTO } from '../mappers';

export const reviewsRouter = Router();

reviewsRouter.use(authMiddleware, requireRole('REVIEWER', 'ADMIN'));

// Annotations awaiting review.
reviewsRouter.get(
  '/queue',
  asyncHandler(async (_req, res) => {
    const annotations = await prisma.annotation.findMany({
      where: { status: { in: ['SUBMITTED', 'IN_REVIEW'] } },
      include: { regions: true, pair: true, author: true },
      orderBy: { updatedAt: 'asc' },
    });
    res.json(
      annotations.map((a) => ({
        annotation: toAnnotationDTO(a),
        pair: toPairDTO(a.pair),
        author: { id: a.author.id, name: a.author.name, email: a.author.email },
      })),
    );
  }),
);

// Reviewer decision: APPROVED | REJECTED | EDITED (with corrected fields).
reviewsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = reviewSchema.parse(req.body);
    const annotation = await prisma.annotation.findUnique({
      where: { id: body.annotationId },
    });
    if (!annotation) throw new HttpError(404, 'Anotacja nie istnieje.');

    // Apply reviewer edits first (attributed to the original author).
    if (body.decision === 'EDITED' && body.edited) {
      await saveAnnotation(annotation.authorId, {
        pairId: annotation.pairId,
        step1HasDifferences: body.edited.step1HasDifferences ?? annotation.step1HasDifferences,
        step2Naturalness: body.edited.step2Naturalness ?? annotation.step2Naturalness,
        step3EmotionChanged: body.edited.step3EmotionChanged ?? annotation.step3EmotionChanged,
        step3EmotionFrom: body.edited.step3EmotionFrom ?? annotation.step3EmotionFrom,
        step3EmotionTo: body.edited.step3EmotionTo ?? annotation.step3EmotionTo,
        globalExpression: body.edited.globalExpression ?? annotation.globalExpression,
        regions: body.edited.regions ?? [],
        submit: true,
      });
    }

    const annStatus = body.decision === 'REJECTED' ? 'REJECTED' : 'APPROVED';
    const assignStatus = body.decision === 'REJECTED' ? 'REJECTED' : 'APPROVED';

    const wallDurationMs = Math.max(
      0,
      annotation.updatedAt.getTime() - annotation.createdAt.getTime(),
    );
    const shouldBackfillDuration =
      annStatus === 'APPROVED' &&
      (annotation.durationMs == null || annotation.durationMs <= 0) &&
      wallDurationMs > 0;

    const result = await prisma.$transaction(async (tx) => {
      await tx.annotation.update({
        where: { id: annotation.id },
        data: {
          status: annStatus,
          ...(shouldBackfillDuration ? { durationMs: wallDurationMs } : {}),
        },
      });
      await tx.assignment.updateMany({
        where: { pairId: annotation.pairId, userId: annotation.authorId },
        data: { status: assignStatus },
      });
      await tx.review.create({
        data: {
          annotationId: annotation.id,
          reviewerId: req.user!.id,
          decision: body.decision,
          comment: body.comment ?? null,
        },
      });
      return tx.annotation.findUnique({
        where: { id: annotation.id },
        include: { regions: true },
      });
    });

    res.json(toAnnotationDTO(result!));
  }),
);
