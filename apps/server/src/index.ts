import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { config } from './config';
import { dataDir, listDataSubdirs, resolveDataFile } from './dataPaths';
import { initDb, prisma } from './db';
import { ensureDemoUsers } from './ensureDemoUsers';
import { errorHandler } from './http';
import { authRouter } from './routes/auth';
import { healthRouter } from './routes/health';
import { schemaRouter } from './routes/schema';
import { datasetsRouter } from './routes/datasets';
import { imagesRouter } from './routes/images';
import { assignmentsRouter } from './routes/assignments';
import { pairsRouter } from './routes/pairs';
import { annotationsRouter } from './routes/annotations';
import { reviewsRouter } from './routes/reviews';
import { statsRouter } from './routes/stats';
import { exportRouter } from './routes/export';
import { usersRouter } from './routes/users';

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

app.get('/health', (_req, res) => res.json({ ok: true }));

app.get('/health/paths', async (_req, res) => {
  const webIndex = path.join(config.webDist, 'index.html');
  const datasets = await prisma.dataset.findMany({
    select: { id: true, name: true, rootDir: true },
    orderBy: { createdAt: 'desc' },
    take: 10,
  });
  const samplePair = await prisma.pair.findFirst({
    orderBy: { order: 'asc' },
    select: { originalPath: true, modifiedPath: true },
  });
  res.json({
    ok: true,
    cwd: process.cwd(),
    fpaRoot: config.fpaRoot,
    serverRoot: config.serverRoot,
    repoRoot: config.repoRoot,
    dataDir,
    webDist: config.webDist,
    taskSchemaPath: config.taskSchemaPath,
    dataSubdirs: listDataSubdirs(),
    exists: {
      webIndex: fs.existsSync(webIndex),
      taskSchema: fs.existsSync(config.taskSchemaPath),
      dataDir: fs.existsSync(dataDir),
      serverDist: fs.existsSync(path.join(config.serverRoot, 'dist', 'index.js')),
    },
    datasets: datasets.map((d) => ({
      ...d,
      rootExists: fs.existsSync(path.join(dataDir, d.rootDir)),
    })),
    samplePairFiles: samplePair
      ? {
          originalPath: samplePair.originalPath,
          originalExists: Boolean(resolveDataFile(samplePair.originalPath)),
          modifiedPath: samplePair.modifiedPath,
          modifiedExists: Boolean(resolveDataFile(samplePair.modifiedPath)),
        }
      : null,
  });
});

const apiRouter = express.Router();
apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/schema', schemaRouter);
apiRouter.use('/datasets', datasetsRouter);
apiRouter.use('/files', imagesRouter);
apiRouter.use('/assignments', assignmentsRouter);
apiRouter.use('/pairs', pairsRouter);
apiRouter.use('/annotations', annotationsRouter);
apiRouter.use('/review', reviewsRouter);
apiRouter.use('/stats', statsRouter);
apiRouter.use('/export', exportRouter);
apiRouter.use('/users', usersRouter);
apiRouter.use((_req, res) => {
  res.status(404).json({ error: 'Nie znaleziono trasy API.' });
});
app.use('/api', apiRouter);

// Legacy paths (local tools, older frontend builds).
app.use('/auth', authRouter);
app.use('/schema', schemaRouter);
app.use('/datasets', datasetsRouter);
app.use('/api/files', imagesRouter);
app.use('/images', imagesRouter);
app.use('/assignments', assignmentsRouter);
app.use('/pairs', pairsRouter);
app.use('/annotations', annotationsRouter);
app.use('/review', reviewsRouter);
app.use('/stats', statsRouter);
app.use('/export', exportRouter);
app.use('/users', usersRouter);

const webDist = config.webDist;
const webIndex = path.join(webDist, 'index.html');
if (fs.existsSync(webIndex)) {
  app.use(express.static(webDist, { index: false, maxAge: '1h' }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    if (req.method !== 'GET') return next();
    res.sendFile(webIndex);
  });
} else {
  // eslint-disable-next-line no-console
  console.warn(`[fpa] web UI not found at ${webIndex} — API only mode`);
}

app.use((req, res, next) => {
  if (req.path.startsWith('/api')) {
    res.status(404).json({ error: 'Nie znaleziono trasy API.' });
    return;
  }
  next();
});

app.use(errorHandler);

const host = process.env.HOST ?? '0.0.0.0';

function start(): void {
  const server = app.listen(config.port, host, () => {
    // eslint-disable-next-line no-console
    console.log(`[fpa] listening on ${host}:${config.port}`);
    // eslint-disable-next-line no-console
    console.log(`[fpa] FPA_ROOT=${config.fpaRoot}`);
    console.log(`[fpa] DATA_DIR=${config.dataDir}`);
    console.log(`[fpa] TASK_SCHEMA=${config.taskSchemaPath}`);
    if (fs.existsSync(webIndex)) {
      // eslint-disable-next-line no-console
      console.log(`[fpa] serving web UI from ${webDist}`);
    }

    void initDb()
      .then(() => ensureDemoUsers())
      .catch((err) => {
        // eslint-disable-next-line no-console
        console.error('[fpa] db background init failed — API dziala, ale zapytania DB moga nie odpowiadac', err);
      });
  });

  server.on('error', (err: NodeJS.ErrnoException) => {
    // eslint-disable-next-line no-console
    console.error(`[fpa] listen failed on ${host}:${config.port}: ${err.message}`);
    process.exit(1);
  });
}

start();
