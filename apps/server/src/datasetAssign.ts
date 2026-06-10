import { prisma } from './db';
import { HttpError } from './http';

export interface AssignTeamOptions {
  datasetId: string;
  userIds: string[];
  count?: number;
  pairIds?: string[];
}

/** Resolve pair ids within a dataset scope (count or explicit list). */
export async function resolvePairIds(
  datasetId: string,
  pairIds?: string[],
  count?: number,
): Promise<string[]> {
  if (pairIds?.length) {
    const pairs = await prisma.pair.findMany({
      where: { id: { in: pairIds }, datasetId },
      select: { id: true },
    });
    if (pairs.length !== pairIds.length) {
      throw new HttpError(400, 'Niektore pary nie naleza do tego datasetu.');
    }
    return pairs.map((p) => p.id);
  }

  const candidates = await prisma.pair.findMany({
    where: { datasetId },
    orderBy: { order: 'asc' },
    select: { id: true },
  });
  const limit = count ?? candidates.length;
  return candidates.slice(0, limit).map((c) => c.id);
}

/**
 * Assign a team to dataset pairs: upsert DatasetAnnotator + Assignment per pair×user.
 * Does not reset APPROVED or IN_REVIEW assignment statuses.
 */
export async function assignTeamToPairs(options: AssignTeamOptions): Promise<number> {
  const { datasetId, userIds, count, pairIds } = options;

  const dataset = await prisma.dataset.findUnique({ where: { id: datasetId } });
  if (!dataset) throw new HttpError(404, 'Dataset nie istnieje.');

  const resolvedPairIds = await resolvePairIds(datasetId, pairIds, count);
  if (resolvedPairIds.length === 0) {
    throw new HttpError(400, 'Brak par do przypisania w tym datasecie.');
  }

  await prisma.$transaction(async (tx) => {
    for (const userId of userIds) {
      await tx.datasetAnnotator.upsert({
        where: { datasetId_userId: { datasetId, userId } },
        update: {},
        create: { datasetId, userId },
      });
    }

    for (const pairId of resolvedPairIds) {
      for (const userId of userIds) {
        await tx.assignment.upsert({
          where: { pairId_userId: { pairId, userId } },
          update: {},
          create: { pairId, userId, status: 'PENDING' },
        });
      }
    }
  });

  return resolvedPairIds.length * userIds.length;
}
