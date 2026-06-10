import { prisma } from './db';
import type { DatasetProgressDTO, DatasetProgressStatus } from '@fpa/shared';

/** Compute dataset completion progress for a multi-rater team. */
export async function computeDatasetProgress(datasetId: string): Promise<DatasetProgressDTO> {
  const annotators = await prisma.datasetAnnotator.findMany({
    where: { datasetId },
    include: { user: { select: { id: true, name: true } } },
  });

  if (annotators.length === 0) {
    return {
      annotatorCount: 0,
      pairCount: 0,
      completePairs: 0,
      percentComplete: 0,
      status: 'NOT_CONFIGURED',
      perUser: [],
      incompletePairs: [],
    };
  }

  const annotatorIds = annotators.map((a) => a.userId);
  const expectedRaters = annotators.length;

  // Scope = pairs that have at least one assignment for a team member.
  const scopedAssignments = await prisma.assignment.findMany({
    where: { userId: { in: annotatorIds }, pair: { datasetId } },
    select: { pairId: true, userId: true, status: true },
  });

  const pairIdsInScope = [...new Set(scopedAssignments.map((a) => a.pairId))];
  const pairCount = pairIdsInScope.length;

  if (pairCount === 0) {
    return {
      annotatorCount: expectedRaters,
      pairCount: 0,
      completePairs: 0,
      percentComplete: 0,
      status: 'IN_PROGRESS',
      perUser: annotators.map((a) => ({
        userId: a.userId,
        name: a.user.name,
        approved: 0,
        pending: 0,
        inReview: 0,
      })),
      incompletePairs: [],
    };
  }

  const approvedAnnotations = await prisma.annotation.findMany({
    where: {
      status: 'APPROVED',
      authorId: { in: annotatorIds },
      pairId: { in: pairIdsInScope },
    },
    select: { pairId: true, authorId: true },
  });

  const approvedByPair = new Map<string, Set<string>>();
  for (const ann of approvedAnnotations) {
    let authors = approvedByPair.get(ann.pairId);
    if (!authors) {
      authors = new Set();
      approvedByPair.set(ann.pairId, authors);
    }
    authors.add(ann.authorId);
  }

  let completePairs = 0;
  const incompletePairs: DatasetProgressDTO['incompletePairs'] = [];

  for (const pairId of pairIdsInScope) {
    const approvedAuthors = approvedByPair.get(pairId) ?? new Set<string>();
    const approvedCount = approvedAuthors.size;
    if (approvedCount === expectedRaters) {
      completePairs++;
    } else {
      incompletePairs.push({
        pairId,
        approvedCount,
        missingUserIds: annotatorIds.filter((id) => !approvedAuthors.has(id)),
      });
    }
  }

  const percentComplete = pairCount > 0 ? Math.round((completePairs / pairCount) * 100) : 0;
  const status: DatasetProgressStatus =
    completePairs === pairCount && pairCount > 0 ? 'COMPLETED' : 'IN_PROGRESS';

  const perUser = annotators.map((a) => {
    const userAssignments = scopedAssignments.filter((as) => as.userId === a.userId);
    return {
      userId: a.userId,
      name: a.user.name,
      approved: userAssignments.filter((as) => as.status === 'APPROVED').length,
      pending: userAssignments.filter((as) =>
        ['PENDING', 'IN_PROGRESS', 'REJECTED'].includes(as.status),
      ).length,
      inReview: userAssignments.filter((as) =>
        ['SUBMITTED', 'IN_REVIEW'].includes(as.status),
      ).length,
    };
  });

  return {
    annotatorCount: expectedRaters,
    pairCount,
    completePairs,
    percentComplete,
    status,
    perUser,
    incompletePairs: incompletePairs.slice(0, 50),
  };
}

/** Backfill DatasetAnnotator rows from existing assignments (one-time / seed). */
export async function backfillDatasetAnnotators(): Promise<number> {
  const assignments = await prisma.assignment.findMany({
    select: { pair: { select: { datasetId: true } }, userId: true },
  });

  const seen = new Set<string>();
  const rows: { datasetId: string; userId: string }[] = [];

  for (const a of assignments) {
    const key = `${a.pair.datasetId}:${a.userId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ datasetId: a.pair.datasetId, userId: a.userId });
  }

  let created = 0;
  for (const row of rows) {
    await prisma.datasetAnnotator.upsert({
      where: { datasetId_userId: { datasetId: row.datasetId, userId: row.userId } },
      update: {},
      create: row,
    });
    created++;
  }
  return created;
}
