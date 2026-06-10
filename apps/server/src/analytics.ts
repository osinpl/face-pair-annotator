import { prisma } from './db';
import type {
  AnnotatorProgressSeriesDTO,
  DatasetAgreementStatsDTO,
  PairDisagreementDTO,
  RaterRatingDTO,
  StatsAnalyticsDTO,
  TeamProgressPointDTO,
} from '@fpa/shared';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function stdDev(values: number[]): number | null {
  if (values.length < 2) return null;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  return round2(Math.sqrt(variance));
}

function toDateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function buildProgressSeries(
  events: { date: string }[],
): TeamProgressPointDTO[] {
  const byDay = new Map<string, number>();
  for (const e of events) {
    byDay.set(e.date, (byDay.get(e.date) ?? 0) + 1);
  }
  const dates = [...byDay.keys()].sort();
  let cumulative = 0;
  return dates.map((date) => {
    const approved = byDay.get(date) ?? 0;
    cumulative += approved;
    return { date, approved, cumulativeApproved: cumulative };
  });
}

type PairGroup = {
  pairId: string;
  pairOrder: number;
  datasetId: string;
  datasetName: string;
  ratings: RaterRatingDTO[];
};

function analyzePairGroup(g: PairGroup): Omit<
  PairDisagreementDTO,
  'pairId' | 'pairOrder' | 'datasetId' | 'datasetName' | 'ratings'
> | null {
  const nat = g.ratings
    .map((r) => r.step2Naturalness)
    .filter((v): v is number => v != null);
  if (nat.length < 2) return null;

  const emotions = g.ratings
    .map((r) => r.step3EmotionChanged)
    .filter((v): v is boolean => v != null);
  const emotionAgree =
    emotions.length >= 2 ? new Set(emotions.map(String)).size === 1 : false;

  const naturalnessAgree = new Set(nat).size === 1;
  const naturalnessStdDev = stdDev(nat);
  const naturalnessSpread = round2(Math.max(...nat) - Math.min(...nat));

  return {
    naturalnessStdDev,
    naturalnessSpread,
    naturalnessAgree,
    emotionAgree,
  };
}

/** Inter-annotator agreement and team progress analytics. */
export async function computeStatsAnalytics(
  datasetIdFilter?: string,
): Promise<StatsAnalyticsDTO> {
  const datasets = await prisma.dataset.findMany({
    where: datasetIdFilter ? { id: datasetIdFilter } : undefined,
    select: { id: true, name: true },
    orderBy: { name: 'asc' },
  });

  const teamByDataset = new Map<string, Set<string>>();
  const annotatorRows = await prisma.datasetAnnotator.findMany({
    where: datasetIdFilter ? { datasetId: datasetIdFilter } : undefined,
    select: { datasetId: true, userId: true },
  });
  for (const row of annotatorRows) {
    let set = teamByDataset.get(row.datasetId);
    if (!set) {
      set = new Set();
      teamByDataset.set(row.datasetId, set);
    }
    set.add(row.userId);
  }

  const annotations = await prisma.annotation.findMany({
    where: {
      status: 'APPROVED',
      step2Naturalness: { not: null },
      pair: datasetIdFilter ? { datasetId: datasetIdFilter } : undefined,
    },
    include: {
      author: { select: { id: true, name: true } },
      pair: {
        select: {
          id: true,
          order: true,
          datasetId: true,
          dataset: { select: { name: true } },
        },
      },
    },
  });

  const pairGroups = new Map<string, PairGroup>();

  for (const ann of annotations) {
    const team = teamByDataset.get(ann.pair.datasetId);
    if (team && !team.has(ann.authorId)) continue;

    let group = pairGroups.get(ann.pairId);
    if (!group) {
      group = {
        pairId: ann.pairId,
        pairOrder: ann.pair.order,
        datasetId: ann.pair.datasetId,
        datasetName: ann.pair.dataset.name,
        ratings: [],
      };
      pairGroups.set(ann.pairId, group);
    }
    group.ratings.push({
      userId: ann.author.id,
      name: ann.author.name,
      step2Naturalness: ann.step2Naturalness,
      step3EmotionChanged: ann.step3EmotionChanged,
    });
  }

  const disagreements: PairDisagreementDTO[] = [];
  const byDatasetPairs = new Map<string, PairDisagreementDTO[]>();

  for (const g of pairGroups.values()) {
    if (g.ratings.length < 2) continue;
    const metrics = analyzePairGroup(g);
    if (!metrics) continue;
    const row: PairDisagreementDTO = { ...g, ...metrics };
    disagreements.push(row);
    const list = byDatasetPairs.get(g.datasetId) ?? [];
    list.push(row);
    byDatasetPairs.set(g.datasetId, list);
  }

  disagreements.sort((a, b) => {
    const sa = a.naturalnessStdDev ?? 0;
    const sb = b.naturalnessStdDev ?? 0;
    if (sb !== sa) return sb - sa;
    return (b.naturalnessSpread ?? 0) - (a.naturalnessSpread ?? 0);
  });

  const datasetAggregates: DatasetAgreementStatsDTO[] = datasets.map((ds) => {
    const pairs = byDatasetPairs.get(ds.id) ?? [];
    const comparablePairs = pairs.length;
    if (comparablePairs === 0) {
      return {
        datasetId: ds.id,
        datasetName: ds.name,
        comparablePairs: 0,
        naturalnessMeanStdDev: null,
        naturalnessAgreementPct: null,
        emotionAgreementPct: null,
        fullAgreementPct: null,
      };
    }

    const stdDevs = pairs
      .map((p) => p.naturalnessStdDev)
      .filter((v): v is number => v != null);
    const natAgree = pairs.filter((p) => p.naturalnessAgree).length;
    const emotionPairs = pairs.filter(
      (p) =>
        p.ratings.length >= 2 &&
        p.ratings.every((r) => r.step3EmotionChanged != null),
    );
    const emoAgree = emotionPairs.filter((p) => p.emotionAgree).length;
    const fullAgree = pairs.filter(
      (p) =>
        p.naturalnessAgree &&
        p.ratings.every((r) => r.step3EmotionChanged != null) &&
        p.emotionAgree,
    ).length;

    return {
      datasetId: ds.id,
      datasetName: ds.name,
      comparablePairs,
      naturalnessMeanStdDev:
        stdDevs.length > 0
          ? round2(stdDevs.reduce((a, b) => a + b, 0) / stdDevs.length)
          : null,
      naturalnessAgreementPct: round2((natAgree / comparablePairs) * 100),
      emotionAgreementPct:
        emotionPairs.length > 0
          ? round2((emoAgree / emotionPairs.length) * 100)
          : null,
      fullAgreementPct: round2((fullAgree / comparablePairs) * 100),
    };
  });

  const approvedAssignments = await prisma.assignment.findMany({
    where: {
      status: 'APPROVED',
      pair: datasetIdFilter ? { datasetId: datasetIdFilter } : undefined,
    },
    select: {
      updatedAt: true,
      userId: true,
      user: { select: { name: true } },
    },
    orderBy: { updatedAt: 'asc' },
  });

  const teamEvents = approvedAssignments.map((a) => ({
    date: toDateKey(a.updatedAt),
    userId: a.userId,
    name: a.user.name,
  }));

  const teamProgress = buildProgressSeries(teamEvents);

  const byUser = new Map<string, { name: string; events: { date: string }[] }>();
  for (const e of teamEvents) {
    let entry = byUser.get(e.userId);
    if (!entry) {
      entry = { name: e.name, events: [] };
      byUser.set(e.userId, entry);
    }
    entry.events.push({ date: e.date });
  }

  const annotatorProgress: AnnotatorProgressSeriesDTO[] = [...byUser.entries()]
    .map(([userId, { name, events }]) => ({
      userId,
      name,
      points: buildProgressSeries(events),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pl'));

  return {
    datasetAggregates,
    topDisagreements: disagreements.slice(0, 25),
    teamProgress,
    annotatorProgress,
  };
}
