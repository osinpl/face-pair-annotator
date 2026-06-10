import { z } from 'zod';
import { REGION_TYPES, ROLES } from '@fpa/shared';

const passwordSchema = z.string().min(8, 'Haslo musi miec co najmniej 8 znakow.');

const bboxGeometry = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number().positive(),
  height: z.number().positive(),
});

const polygonGeometry = z.object({
  points: z.array(z.number()).min(6), // at least 3 points (x,y pairs)
});

export const regionSchema = z
  .object({
    id: z.string().optional(),
    type: z.enum(REGION_TYPES),
    faceRegion: z.string().min(1),
    geometry: z.union([bboxGeometry, polygonGeometry]),
    isQualityArtifact: z.boolean().optional().default(false),
  })
  .refine(
    (r) => (r.type === 'BBOX' ? 'width' in r.geometry : 'points' in r.geometry),
    { message: 'Geometria nie pasuje do typu regionu.' },
  );

export const saveAnnotationSchema = z.object({
  pairId: z.string().min(1),
  step1HasDifferences: z.boolean().nullable(),
  step2Naturalness: z.number().int().min(1).max(3).nullable(),
  step3EmotionChanged: z.boolean().nullable(),
  step3EmotionFrom: z.string().nullable().optional(),
  step3EmotionTo: z.string().nullable().optional(),
  globalExpression: z.boolean().optional().default(false),
  regions: z.array(regionSchema).default([]),
  durationMs: z.number().int().nonnegative().nullable().optional(),
  submit: z.boolean().optional().default(false),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const importDatasetSchema = z.object({
  name: z.string().min(1),
  // Subdirectory inside DATA_DIR, or "." for the root data dir.
  subdir: z.string().optional().default('.'),
  // Optional manifest filename (JSON or CSV) relative to the dataset dir.
  manifest: z.string().optional(),
});

export const reviewSchema = z.object({
  annotationId: z.string().min(1),
  decision: z.enum(['APPROVED', 'REJECTED', 'EDITED']),
  comment: z.string().optional(),
  // When decision is EDITED, the reviewer may submit corrected fields.
  edited: saveAnnotationSchema.partial().optional(),
});

export const assignSchema = z.object({
  datasetId: z.string().min(1),
  userId: z.string().min(1),
  // Number of pairs to assign, or specific pair ids.
  count: z.number().int().positive().optional(),
  pairIds: z.array(z.string()).optional(),
});

export const assignTeamSchema = z.object({
  userIds: z.array(z.string().min(1)).min(1),
  count: z.number().int().positive().optional(),
  pairIds: z.array(z.string()).optional(),
});

export const createUserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1),
  password: passwordSchema,
  role: z.enum(ROLES),
});

export const updateUserSchema = z
  .object({
    email: z.string().email().optional(),
    name: z.string().min(1).optional(),
    role: z.enum(ROLES).optional(),
  })
  .refine((b) => b.email !== undefined || b.name !== undefined || b.role !== undefined, {
    message: 'Podaj co najmniej jedno pole do aktualizacji.',
  });

export const resetPasswordSchema = z.object({
  password: passwordSchema,
});

export const setActiveSchema = z.object({
  active: z.boolean(),
});
