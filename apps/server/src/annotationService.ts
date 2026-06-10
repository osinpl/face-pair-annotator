import { prisma } from './db';
import { HttpError } from './http';
import { getFaceRegionIds } from './schema';
import type { SaveAnnotationPayload } from '@fpa/shared';

// Create or update the annotation authored by `authorId` for a given pair.
// Replaces the full set of regions. When `submit` is true the annotation moves
// to SUBMITTED and the assignment (if any) to IN_REVIEW.
export async function saveAnnotation(authorId: string, payload: SaveAnnotationPayload) {
  const pair = await prisma.pair.findUnique({ where: { id: payload.pairId } });
  if (!pair) throw new HttpError(404, 'Para nie istnieje.');

  // Validate face region ids against the configured schema.
  const allowed = new Set(getFaceRegionIds());
  for (const r of payload.regions) {
    if (!allowed.has(r.faceRegion)) {
      throw new HttpError(400, `Nieznany region twarzy: ${r.faceRegion}`);
    }
  }

  // Conditional-logic guard: if step1 is NO, step3/step4 are cleared.
  const hasDiff = payload.step1HasDifferences === true;
  const regions = hasDiff ? payload.regions : [];
  const emotionChanged = hasDiff ? payload.step3EmotionChanged : null;
  const globalExpr = hasDiff ? (payload.globalExpression ?? false) : false;

  const status = payload.submit ? 'SUBMITTED' : 'DRAFT';

  const annotation = await prisma.$transaction(async (tx) => {
    const existing = await tx.annotation.findUnique({
      where: { pairId_authorId: { pairId: payload.pairId, authorId } },
    });

    const data = {
      status,
      step1HasDifferences: payload.step1HasDifferences,
      step2Naturalness: payload.step2Naturalness,
      step3EmotionChanged: emotionChanged,
      step3EmotionFrom: hasDiff ? payload.step3EmotionFrom ?? null : null,
      step3EmotionTo: hasDiff ? payload.step3EmotionTo ?? null : null,
      globalExpression: globalExpr,
      durationMs: (() => {
        if (payload.durationMs != null && payload.durationMs > 0) return payload.durationMs;
        if (existing?.durationMs != null && existing.durationMs > 0) return existing.durationMs;
        if (existing && payload.submit) {
          const wall = existing.updatedAt.getTime() - existing.createdAt.getTime();
          if (wall > 0) return wall;
        }
        return null;
      })(),
    };

    let ann;
    if (existing) {
      ann = await tx.annotation.update({ where: { id: existing.id }, data });
      await tx.region.deleteMany({ where: { annotationId: existing.id } });
    } else {
      ann = await tx.annotation.create({
        data: { pairId: payload.pairId, authorId, ...data },
      });
    }

    if (regions.length > 0) {
      await tx.region.createMany({
        data: regions.map((r) => ({
          annotationId: ann.id,
          type: r.type,
          faceRegion: r.faceRegion,
          geometry: JSON.stringify(r.geometry),
          isQualityArtifact: r.isQualityArtifact ?? false,
        })),
      });
    }

    // Sync the assignment status.
    const assignmentStatus = payload.submit ? 'IN_REVIEW' : 'IN_PROGRESS';
    await tx.assignment.updateMany({
      where: { pairId: payload.pairId, userId: authorId },
      data: { status: assignmentStatus },
    });

    return tx.annotation.findUnique({
      where: { id: ann.id },
      include: { regions: true },
    });
  });

  return annotation!;
}
