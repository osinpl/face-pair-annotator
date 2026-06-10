// Shared types and constants for the Face Pair Annotator.
// Consumed by both the Express backend and the React frontend.

// ---------------------------------------------------------------------------
// Roles & statuses (kept as string unions; persisted as plain strings so the
// same model works on SQLite and Postgres without native enums).
// ---------------------------------------------------------------------------

export const ROLES = ['ANNOTATOR', 'REVIEWER', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

export const ASSIGNMENT_STATUSES = [
  'PENDING',
  'IN_PROGRESS',
  'SUBMITTED',
  'IN_REVIEW',
  'APPROVED',
  'REJECTED',
] as const;
export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];

export const ANNOTATION_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'IN_REVIEW',
  'APPROVED',
  'REJECTED',
] as const;
export type AnnotationStatus = (typeof ANNOTATION_STATUSES)[number];

export const REGION_TYPES = ['BBOX', 'POLYGON'] as const;
export type RegionType = (typeof REGION_TYPES)[number];

export const REVIEW_DECISIONS = ['APPROVED', 'REJECTED', 'EDITED'] as const;
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number];

export const NATURALNESS_VALUES = [1, 2, 3] as const;
export type Naturalness = (typeof NATURALNESS_VALUES)[number];

// ---------------------------------------------------------------------------
// Task schema (mirrors config/task-schema.json)
// ---------------------------------------------------------------------------

export interface ScaleOption {
  value: number;
  label: string;
  shortcut?: string;
}

export interface FaceRegionDef {
  id: string;
  label: string;
  shortcut?: string;
  color: string;
}

export interface EmotionDef {
  id: string;
  label: string;
}

export interface StepDef {
  id: string;
  label: string;
  type: 'boolean' | 'scale' | 'regions';
  required: boolean;
  help?: string;
  showIf?: Record<string, boolean>;
}

export interface TaskSchema {
  version: number;
  title: string;
  locale: string;
  steps: {
    step1: StepDef;
    step2: StepDef;
    step3: StepDef;
    step4: StepDef;
  };
  naturalnessScale: ScaleOption[];
  faceRegions: FaceRegionDef[];
  emotions: EmotionDef[];
  qualityArtifactTag: { id: string; label: string; shortcut?: string };
  globalExpression: { id: string; label: string; shortcut?: string };
  shortcuts: Record<string, string>;
  distortionExamples: string[];
}

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------

export interface BBoxGeometry {
  // Pixel coordinates relative to the modified image natural size.
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PolygonGeometry {
  // Flat list of pixel coordinates: [x1, y1, x2, y2, ...]
  points: number[];
}

export type RegionGeometry = BBoxGeometry | PolygonGeometry;

export interface RegionDTO {
  id?: string;
  type: RegionType;
  faceRegion: string;
  geometry: RegionGeometry;
  isQualityArtifact?: boolean;
  // Client-only visibility flag (not persisted by the backend).
  hidden?: boolean;
}

// ---------------------------------------------------------------------------
// API DTOs
// ---------------------------------------------------------------------------

export interface UserDTO {
  id: string;
  email: string;
  name: string;
  role: Role;
  active: boolean;
  createdAt: string;
}

export interface CreateUserPayload {
  email: string;
  name: string;
  password: string;
  role: Role;
}

export interface UpdateUserPayload {
  email?: string;
  name?: string;
  role?: Role;
}

export interface ResetUserPasswordPayload {
  password: string;
}

export interface SetUserActivePayload {
  active: boolean;
}

export interface AuthResponse {
  token: string;
  user: UserDTO;
}

export interface DatasetDTO {
  id: string;
  name: string;
  rootDir: string;
  manifestSource: string | null;
  pairCount: number;
  createdAt: string;
}

export interface PairDTO {
  id: string;
  datasetId: string;
  originalPath: string;
  modifiedPath: string;
  originalUrl: string;
  modifiedUrl: string;
  order: number;
  metadata: Record<string, unknown> | null;
}

export interface AnnotationDTO {
  id: string;
  pairId: string;
  authorId: string;
  version: number;
  status: AnnotationStatus;
  step1HasDifferences: boolean | null;
  step2Naturalness: number | null;
  step3EmotionChanged: boolean | null;
  step3EmotionFrom: string | null;
  step3EmotionTo: string | null;
  globalExpression: boolean;
  regions: RegionDTO[];
  durationMs: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface AssignmentDTO {
  id: string;
  pairId: string;
  userId: string;
  status: AssignmentStatus;
  pair?: PairDTO;
  annotation?: AnnotationDTO | null;
}

export interface ReviewDTO {
  id: string;
  annotationId: string;
  reviewerId: string;
  decision: ReviewDecision;
  comment: string | null;
  createdAt: string;
}

export interface StatsDTO {
  totalPairs: number;
  byStatus: Record<AssignmentStatus, number>;
  myCompleted: number;
  myPending: number;
  /** Średni czas bieżącego użytkownika (zatwierdzone / w recenzji). */
  avgDurationMs: number | null;
  /** Średni czas całego zespołu — do widoku zbiorczego na stronie statystyk. */
  teamAvgDurationMs: number | null;
  annotationsWithDuration: number;
}

export interface RaterRatingDTO {
  userId: string;
  name: string;
  step2Naturalness: number | null;
  step3EmotionChanged: boolean | null;
}

export interface PairDisagreementDTO {
  pairId: string;
  pairOrder: number;
  datasetId: string;
  datasetName: string;
  ratings: RaterRatingDTO[];
  naturalnessStdDev: number | null;
  naturalnessSpread: number | null;
  naturalnessAgree: boolean;
  emotionAgree: boolean;
}

export interface DatasetAgreementStatsDTO {
  datasetId: string;
  datasetName: string;
  comparablePairs: number;
  naturalnessMeanStdDev: number | null;
  naturalnessAgreementPct: number | null;
  emotionAgreementPct: number | null;
  fullAgreementPct: number | null;
}

export interface TeamProgressPointDTO {
  date: string;
  approved: number;
  cumulativeApproved: number;
}

export interface AnnotatorProgressSeriesDTO {
  userId: string;
  name: string;
  points: TeamProgressPointDTO[];
}

export interface StatsAnalyticsDTO {
  datasetAggregates: DatasetAgreementStatsDTO[];
  topDisagreements: PairDisagreementDTO[];
  teamProgress: TeamProgressPointDTO[];
  annotatorProgress: AnnotatorProgressSeriesDTO[];
}

export type DatasetProgressStatus = 'NOT_CONFIGURED' | 'IN_PROGRESS' | 'COMPLETED';

export interface DatasetProgressUserDTO {
  userId: string;
  name: string;
  approved: number;
  pending: number;
  inReview: number;
}

export interface DatasetIncompletePairDTO {
  pairId: string;
  approvedCount: number;
  missingUserIds: string[];
}

export interface DatasetProgressDTO {
  annotatorCount: number;
  pairCount: number;
  completePairs: number;
  percentComplete: number;
  status: DatasetProgressStatus;
  perUser: DatasetProgressUserDTO[];
  incompletePairs: DatasetIncompletePairDTO[];
}

export interface AssignTeamPayload {
  userIds: string[];
  count?: number;
  pairIds?: string[];
}

export interface ExportIncompletePairDTO {
  pair_id: string;
  approved_count: number;
  missing_authors: string[];
}

export interface ExportReportDTO {
  expected_raters: number;
  exported_pairs: number;
  skipped_pairs: number;
  incomplete_pairs: ExportIncompletePairDTO[];
}

export interface ExportRatingDTO {
  author: string;
  author_id: string;
  has_differences: boolean | null;
  naturalness: number | null;
  emotion_changed: boolean | null;
  emotion_from: string | null;
  emotion_to: string | null;
  global_expression: boolean;
  regions: RegionDTO[];
  duration_ms: number | null;
  updated_at: string;
}

export interface ExportPairDTO {
  pair_id: string;
  rater_count: number;
  ratings: ExportRatingDTO[];
}

// Payload to save/update an annotation (draft autosave or submit).
export interface SaveAnnotationPayload {
  pairId: string;
  step1HasDifferences: boolean | null;
  step2Naturalness: number | null;
  step3EmotionChanged: boolean | null;
  step3EmotionFrom?: string | null;
  step3EmotionTo?: string | null;
  globalExpression?: boolean;
  regions: RegionDTO[];
  durationMs?: number | null;
  submit?: boolean;
}
