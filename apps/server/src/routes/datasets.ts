import { Router } from 'express';
import multer from 'multer';
import { prisma } from '../db';
import { authMiddleware, requireRole } from '../auth';
import { asyncHandler, HttpError } from '../http';
import { importDatasetSchema, assignSchema, assignTeamSchema } from '../validation';
import { importDataset, importDatasetFromZip } from '../dataset';
import { toDatasetDTO } from '../mappers';
import { assignTeamToPairs } from '../datasetAssign';
import { computeDatasetProgress } from '../datasetProgress';

export const datasetsRouter = Router();

// In-memory upload for ZIP archives (limit configurable via env, default 2 GB).
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: Number(process.env.MAX_UPLOAD_BYTES ?? 2 * 1024 * 1024 * 1024) },
});

datasetsRouter.use(authMiddleware);

datasetsRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const datasets = await prisma.dataset.findMany({
      include: { _count: { select: { pairs: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json(datasets.map(toDatasetDTO));
  }),
);

datasetsRouter.get(
  '/:id/progress',
  requireRole('ADMIN', 'REVIEWER'),
  asyncHandler(async (req, res) => {
    const dataset = await prisma.dataset.findUnique({ where: { id: req.params.id } });
    if (!dataset) throw new HttpError(404, 'Dataset nie istnieje.');
    res.json(await computeDatasetProgress(req.params.id));
  }),
);

datasetsRouter.post(
  '/import',
  requireRole('ADMIN', 'REVIEWER'),
  asyncHandler(async (req, res) => {
    const body = importDatasetSchema.parse(req.body);
    const dataset = await importDataset(body);
    res.status(201).json(toDatasetDTO(dataset));
  }),
);

// Import by uploading a ZIP archive of paired image folders.
datasetsRouter.post(
  '/import-zip',
  requireRole('ADMIN', 'REVIEWER'),
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const name = (req.body?.name ?? '').toString().trim();
    if (!name) throw new HttpError(400, 'Podaj nazwe datasetu.');
    if (!req.file) throw new HttpError(400, 'Brak pliku ZIP (pole "file").');
    const dataset = await importDatasetFromZip({ name, buffer: req.file.buffer });
    res.status(201).json(toDatasetDTO(dataset));
  }),
);

// Assign a team of annotators to dataset pairs (same pairs for all members).
datasetsRouter.post(
  '/:datasetId/assign-team',
  requireRole('ADMIN', 'REVIEWER'),
  asyncHandler(async (req, res) => {
    const body = assignTeamSchema.parse(req.body);
    const assigned = await assignTeamToPairs({
      datasetId: req.params.datasetId,
      userIds: body.userIds,
      count: body.count,
      pairIds: body.pairIds,
    });
    res.status(201).json({ assigned });
  }),
);

// Legacy single-user assign — delegates to assign-team.
datasetsRouter.post(
  '/assign',
  requireRole('ADMIN', 'REVIEWER'),
  asyncHandler(async (req, res) => {
    const body = assignSchema.parse(req.body);
    const assigned = await assignTeamToPairs({
      datasetId: body.datasetId,
      userIds: [body.userId],
      count: body.count,
      pairIds: body.pairIds,
    });
    res.status(201).json({ assigned });
  }),
);
