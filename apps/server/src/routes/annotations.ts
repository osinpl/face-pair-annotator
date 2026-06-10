import { Router } from 'express';
import { authMiddleware } from '../auth';
import { asyncHandler } from '../http';
import { saveAnnotationSchema } from '../validation';
import { saveAnnotation } from '../annotationService';
import { toAnnotationDTO } from '../mappers';

export const annotationsRouter = Router();

annotationsRouter.use(authMiddleware);

// Create or update (autosave draft or submit) the current user's annotation.
annotationsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const payload = saveAnnotationSchema.parse(req.body);
    const annotation = await saveAnnotation(req.user!.id, payload);
    res.json(toAnnotationDTO(annotation));
  }),
);
