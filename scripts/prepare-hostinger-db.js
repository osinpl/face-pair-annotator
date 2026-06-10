'use strict';

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const serverDir = path.join(root, 'apps', 'server');
const dataDir = path.join(serverDir, 'data');
const dbFile = path.join(dataDir, 'app.db');

fs.mkdirSync(path.join(dataDir, 'images'), { recursive: true });

// Fresh DB for each package.
for (const f of [dbFile, `${dbFile}-journal`]) {
  if (fs.existsSync(f)) fs.unlinkSync(f);
}

process.env.FPA_ROOT = root;
process.env.DATABASE_URL = `file:${dbFile}`;

const prismaEntry = path.join(root, 'node_modules', 'prisma', 'build', 'index.js');
if (!fs.existsSync(prismaEntry)) {
  console.error('[fpa] Brak prisma CLI — uruchom npm install');
  process.exit(1);
}

// eslint-disable-next-line no-console
console.log('[fpa] prisma migrate deploy…');
execFileSync(process.execPath, [prismaEntry, 'migrate', 'deploy'], {
  cwd: serverDir,
  env: process.env,
  stdio: 'inherit',
});

if (process.env.PACKAGE_SEED !== 'false') {
  const seedScript = path.join(serverDir, 'dist-seed', 'prisma', 'seed.js');
  if (fs.existsSync(seedScript)) {
    // eslint-disable-next-line no-console
    console.log('[fpa] seed (demo users + sample dataset)…');
    execFileSync(process.execPath, [seedScript], { cwd: serverDir, env: process.env, stdio: 'inherit' });
  }
}

if (!fs.existsSync(dbFile)) {
  console.error('[fpa] Nie utworzono app.db');
  process.exit(1);
}

// eslint-disable-next-line no-console
console.log(`[fpa] OK: ${dbFile} (${fs.statSync(dbFile).size} bytes)`);
