import type {
  AnnotationDTO,
  AssignmentDTO,
  DatasetDTO,
  PairDTO,
  RegionDTO,
  RegionGeometry,
  RegionType,
  ReviewDTO,
  UserDTO,
} from '@fpa/shared';

// Build a URL the frontend can use to load an image stored relative to DATA_DIR.
export function imageUrl(relPath: string): string {
  const encoded = relPath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return `/api/files/${encoded}`;
}

export function toUserDTO(u: {
  id: string;
  email: string;
  name: string;
  role: string;
  active: boolean;
  createdAt: Date;
}): UserDTO {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role as UserDTO['role'],
    active: u.active,
    createdAt: u.createdAt.toISOString(),
  };
}

export function toDatasetDTO(d: {
  id: string;
  name: string;
  rootDir: string;
  manifestSource: string | null;
  createdAt: Date;
  _count?: { pairs: number };
}): DatasetDTO {
  return {
    id: d.id,
    name: d.name,
    rootDir: d.rootDir,
    manifestSource: d.manifestSource,
    pairCount: d._count?.pairs ?? 0,
    createdAt: d.createdAt.toISOString(),
  };
}

export function toPairDTO(p: {
  id: string;
  datasetId: string;
  originalPath: string;
  modifiedPath: string;
  order: number;
  metadata: string | null;
}): PairDTO {
  return {
    id: p.id,
    datasetId: p.datasetId,
    originalPath: p.originalPath,
    modifiedPath: p.modifiedPath,
    originalUrl: imageUrl(p.originalPath),
    modifiedUrl: imageUrl(p.modifiedPath),
    order: p.order,
    metadata: p.metadata ? (JSON.parse(p.metadata) as Record<string, unknown>) : null,
  };
}

export function toRegionDTO(r: {
  id: string;
  type: string;
  faceRegion: string;
  geometry: string;
  isQualityArtifact: boolean;
}): RegionDTO {
  return {
    id: r.id,
    type: r.type as RegionType,
    faceRegion: r.faceRegion,
    geometry: JSON.parse(r.geometry) as RegionGeometry,
    isQualityArtifact: r.isQualityArtifact,
  };
}

type AnnotationRow = {
  id: string;
  pairId: string;
  authorId: string;
  version: number;
  status: string;
  step1HasDifferences: boolean | null;
  step2Naturalness: number | null;
  step3EmotionChanged: boolean | null;
  step3EmotionFrom: string | null;
  step3EmotionTo: string | null;
  globalExpression: boolean;
  durationMs: number | null;
  createdAt: Date;
  updatedAt: Date;
  regions?: Parameters<typeof toRegionDTO>[0][];
};

export function toAnnotationDTO(a: AnnotationRow): AnnotationDTO {
  return {
    id: a.id,
    pairId: a.pairId,
    authorId: a.authorId,
    version: a.version,
    status: a.status as AnnotationDTO['status'],
    step1HasDifferences: a.step1HasDifferences,
    step2Naturalness: a.step2Naturalness,
    step3EmotionChanged: a.step3EmotionChanged,
    step3EmotionFrom: a.step3EmotionFrom,
    step3EmotionTo: a.step3EmotionTo,
    globalExpression: a.globalExpression,
    regions: (a.regions ?? []).map(toRegionDTO),
    durationMs: a.durationMs,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  };
}

export function toReviewDTO(r: {
  id: string;
  annotationId: string;
  reviewerId: string;
  decision: string;
  comment: string | null;
  createdAt: Date;
}): ReviewDTO {
  return {
    id: r.id,
    annotationId: r.annotationId,
    reviewerId: r.reviewerId,
    decision: r.decision as ReviewDTO['decision'],
    comment: r.comment,
    createdAt: r.createdAt.toISOString(),
  };
}

export function toAssignmentDTO(
  a: {
    id: string;
    pairId: string;
    userId: string;
    status: string;
    pair?: Parameters<typeof toPairDTO>[0];
  },
  annotation?: AnnotationRow | null,
): AssignmentDTO {
  return {
    id: a.id,
    pairId: a.pairId,
    userId: a.userId,
    status: a.status as AssignmentDTO['status'],
    pair: a.pair ? toPairDTO(a.pair) : undefined,
    annotation: annotation ? toAnnotationDTO(annotation) : annotation === null ? null : undefined,
  };
}
