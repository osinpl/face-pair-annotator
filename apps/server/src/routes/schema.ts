import { Router } from 'express';
import { authMiddleware } from '../auth';
import { asyncHandler } from '../http';
import { loadTaskSchema } from '../schema';

export const schemaRouter = Router();

schemaRouter.get(
  '/',
  authMiddleware,
  asyncHandler(async (_req, res) => {
    res.json(loadTaskSchema());
  }),
);
