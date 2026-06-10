'use strict';

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { getPaths, restoreBundledPrismaClient } = require('./restore-prisma-client');

const root = path.join(__dirname, '..');
const serverDir = path.join(root, 'apps', 'server');
const { installed: installedClientDir } = getPaths(root);
const installedClient = path.join(installedClientDir, 'index.js');

function copyBundledClient() {
  try {
    restoreBundledPrismaClient(root, (msg) => {
      // eslint-disable-next-line no-console
      console.log(`[fpa] postinstall: ${msg}`);
    });
    return true;
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(`[fpa] postinstall: ${err.message}`);
    return false;
  }
}

if (process.env.FPA_SKIP_POSTINSTALL === '1') {
  if (copyBundledClient()) {
    // eslint-disable-next-line no-console
    console.log('[fpa] postinstall skipped (FPA_SKIP_POSTINSTALL=1)');
    process.exit(0);
  }
  // eslint-disable-next-line no-console
  console.error(
    '[fpa] postinstall: FPA_SKIP_POSTINSTALL=1 but brak kompletnego Prisma client w paczce',
  );
  process.exit(1);
}

if (fs.existsSync(installedClient)) {
  try {
    const installedPkg = JSON.parse(
      fs.readFileSync(path.join(installedClientDir, 'package.json'), 'utf8'),
    );
    const expectedPkg = JSON.parse(
      fs.readFileSync(path.join(root, 'node_modules', '@prisma', 'client', 'package.json'), 'utf8'),
    );
    if (installedPkg.version === expectedPkg.version) {
      // eslint-disable-next-line no-console
      console.log(`[fpa] postinstall: prisma client present (${installedPkg.version}), skip generate`);
      process.exit(0);
    }
    // eslint-disable-next-line no-console
    console.log(
      `[fpa] postinstall: prisma client stale (${installedPkg.version} != ${expectedPkg.version}), regenerating…`,
    );
  } catch {
    // eslint-disable-next-line no-console
    console.log('[fpa] postinstall: prisma client present, skip generate');
    process.exit(0);
  }
}

if (copyBundledClient()) {
  process.exit(0);
}

const prismaEntry = path.join(root, 'node_modules', 'prisma', 'build', 'index.js');
if (!fs.existsSync(prismaEntry)) {
  // eslint-disable-next-line no-console
  console.warn('[fpa] postinstall: prisma CLI missing — skip (pre-built deploy may still work)');
  process.exit(0);
}

// eslint-disable-next-line no-console
console.log('[fpa] postinstall: prisma generate (no npm subprocess)…');
execFileSync(process.execPath, [prismaEntry, 'generate'], {
  cwd: serverDir,
  env: { ...process.env, FPA_ROOT: root },
  stdio: 'inherit',
});
