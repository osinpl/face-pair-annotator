import fs from 'node:fs';
import type { TaskSchema } from '@fpa/shared';
import { config } from './config';

let cached: TaskSchema | null = null;

export function loadTaskSchema(): TaskSchema {
  if (cached) return cached;
  const raw = fs.readFileSync(config.taskSchemaPath, 'utf-8');
  cached = JSON.parse(raw) as TaskSchema;
  return cached;
}

export function getFaceRegionIds(): string[] {
  return loadTaskSchema().faceRegions.map((r) => r.id);
}
