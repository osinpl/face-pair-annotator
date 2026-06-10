import { Router } from 'express';
import { prisma } from '../db';
import { authMiddleware, requireRole } from '../auth';
import { asyncHandler, HttpError } from '../http';
import { loadTaskSchema } from '../schema';
import type { BBoxGeometry, PolygonGeometry, RegionGeometry, RegionDTO } from '@fpa/shared';

export const exportRouter = Router();

exportRouter.use(authMiddleware, requireRole('REVIEWER', 'ADMIN'));

function isBBox(g: RegionGeometry): g is BBoxGeometry {
  return (g as BBoxGeometry).width !== undefined;
}

function mapRegions(regions: { type: string; faceRegion: string; geometry: string; isQualityArtifact: boolean }[]): RegionDTO[] {
  return regions.map((r) => ({
    type: r.type as RegionDTO['type'],
    faceRegion: r.faceRegion,
    geometry: JSON.parse(r.geometry) as RegionGeometry,
    isQualityArtifact: r.isQualityArtifact,
  }));
}

// Export APPROVED annotations of a dataset (schema v2, N ratings per pair).
exportRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const datasetId = req.query.datasetId as string | undefined;
    if (!datasetId) {
      throw new HttpError(400, 'Parametr datasetId jest wymagany.');
    }

    const schema = loadTaskSchema();

    const annotators = await prisma.datasetAnnotator.findMany({
      where: { datasetId },
      include: { user: { select: { id: true, email: true } } },
    });

    if (annotators.length === 0) {
      throw new HttpError(400, 'Brak zespolu anotatorow dla tego datasetu.');
    }

    const expectedRaters = annotators.length;
    const expectedRaterIds = annotators.map((a) => a.userId);
    const userEmailById = new Map(annotators.map((a) => [a.userId, a.user.email]));

    const annotations = await prisma.annotation.findMany({
      where: {
        status: 'APPROVED',
        authorId: { in: expectedRaterIds },
        pair: { datasetId },
      },
      include: { regions: true, pair: true, author: true },
    });

    const byPair = new Map<string, typeof annotations>();
    for (const a of annotations) {
      const group = byPair.get(a.pairId) ?? [];
      group.push(a);
      byPair.set(a.pairId, group);
    }

    const categories = schema.faceRegions.map((r, idx) => ({
      id: idx + 1,
      name: r.id,
      label: r.label,
    }));
    const categoryId = new Map(categories.map((c) => [c.name, c.id]));

    const images: unknown[] = [];
    const cocoAnnotations: unknown[] = [];
    const pairMeta: unknown[] = [];
    const incompletePairs: {
      pair_id: string;
      approved_count: number;
      missing_authors: string[];
    }[] = [];

    let imgId = 1;
    let annId = 1;
    let exportedPairs = 0;
    let skippedPairs = 0;

    for (const [pairId, group] of byPair) {
      const uniqueAuthors = new Set(group.map((a) => a.authorId));
      if (uniqueAuthors.size !== expectedRaters) {
        skippedPairs++;
        const missingIds = expectedRaterIds.filter((id) => !uniqueAuthors.has(id));
        incompletePairs.push({
          pair_id: pairId,
          approved_count: uniqueAuthors.size,
          missing_authors: missingIds.map((id) => userEmailById.get(id) ?? id),
        });
        continue;
      }

      exportedPairs++;
      const pair = group[0]!.pair;
      const originalImgId = imgId++;
      const modifiedImgId = imgId++;

      images.push(
        { id: originalImgId, role: 'original', file_name: pair.originalPath, pair_id: pairId },
        { id: modifiedImgId, role: 'modified', file_name: pair.modifiedPath, pair_id: pairId },
      );

      const ratings = group.map((a) => ({
        author: a.author.email,
        author_id: a.authorId,
        has_differences: a.step1HasDifferences,
        naturalness: a.step2Naturalness,
        emotion_changed: a.step3EmotionChanged,
        emotion_from: a.step3EmotionFrom,
        emotion_to: a.step3EmotionTo,
        global_expression: a.globalExpression,
        regions: mapRegions(a.regions),
        duration_ms: a.durationMs,
        updated_at: a.updatedAt.toISOString(),
      }));

      for (const a of group) {
        for (const region of a.regions) {
          const geom = JSON.parse(region.geometry) as RegionGeometry;
          let bbox: number[];
          let segmentation: number[][] = [];
          let area = 0;
          if (isBBox(geom)) {
            bbox = [geom.x, geom.y, geom.width, geom.height];
            area = geom.width * geom.height;
          } else {
            const pts = (geom as PolygonGeometry).points;
            const xs = pts.filter((_, i) => i % 2 === 0);
            const ys = pts.filter((_, i) => i % 2 === 1);
            const minX = Math.min(...xs);
            const minY = Math.min(...ys);
            const w = Math.max(...xs) - minX;
            const h = Math.max(...ys) - minY;
            bbox = [minX, minY, w, h];
            area = w * h;
            segmentation = [pts];
          }
          cocoAnnotations.push({
            id: annId++,
            image_id: modifiedImgId,
            category_id: categoryId.get(region.faceRegion) ?? 0,
            face_region: region.faceRegion,
            bbox,
            segmentation,
            area,
            iscrowd: 0,
            quality_artifact: region.isQualityArtifact,
            pair_id: pairId,
            rating_author_id: a.authorId,
          });
        }
      }

      pairMeta.push({
        pair_id: pairId,
        rater_count: expectedRaters,
        ratings,
        original_image_id: originalImgId,
        modified_image_id: modifiedImgId,
      });
    }

    // Pairs with partial approvals that had zero entries in byPair are not counted;
    // pairs in scope with no approved annotations are also incomplete.
    const scopedPairIds = await prisma.assignment.findMany({
      where: { userId: { in: expectedRaterIds }, pair: { datasetId } },
      select: { pairId: true },
      distinct: ['pairId'],
    });
    const reportedIncomplete = new Set(incompletePairs.map((p) => p.pair_id));
    for (const { pairId } of scopedPairIds) {
      if (byPair.has(pairId) || reportedIncomplete.has(pairId)) continue;
      skippedPairs++;
      incompletePairs.push({
        pair_id: pairId,
        approved_count: 0,
        missing_authors: expectedRaterIds.map((id) => userEmailById.get(id) ?? id),
      });
    }

    res.setHeader('Content-Disposition', 'attachment; filename="annotations-coco.json"');
    res.json({
      info: {
        description: schema.title,
        schema_version: 2,
        task_schema_version: schema.version,
        exported_at: new Date().toISOString(),
        dataset_id: datasetId,
      },
      export_report: {
        expected_raters: expectedRaters,
        exported_pairs: exportedPairs,
        skipped_pairs: skippedPairs,
        incomplete_pairs: incompletePairs,
      },
      categories,
      images,
      annotations: cocoAnnotations,
      pairs: pairMeta,
    });
  }),
);
