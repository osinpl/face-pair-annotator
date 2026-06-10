// eslint-disable-next-line no-console
console.log('[fpa] boot');

// Hostinger shared hosting: strict thread limits crash Node 20 during platform init.
process.env.UV_THREADPOOL_SIZE ??= '1';

'use strict';

const fs = require('node:fs');
const path = require('node:path');

function log(...args) {
  // eslint-disable-next-line no-console
  console.log('[fpa]', ...args);
}

function fail(message, err) {
  // eslint-disable-next-line no-console
  console.error('[fpa] FATAL:', message);
  if (err) {
    // eslint-disable-next-line no-console
    console.error(err.stack || err);
  }
  process.exit(1);
}

let httpReady = false;

process.on('uncaughtException', (err) => {
  // eslint-disable-next-line no-console
  console.error('[fpa] uncaughtException:', err.stack || err);
  if (!httpReady) fail('uncaughtException', err);
});

process.on('unhandledRejection', (reason) => {
  const err = reason instanceof Error ? reason : new Error(String(reason));
  // eslint-disable-next-line no-console
  console.error('[fpa] unhandledRejection:', err.stack || err);
  if (!httpReady) fail('unhandledRejection', err);
});

process.env.FPA_ROOT = __dirname;

const { getPaths, restoreBundledPrismaClient } = require('./scripts/restore-prisma-client');

const serverDir = path.join(__dirname, 'apps', 'server');
const serverEntry = path.join(serverDir, 'dist', 'index.js');
const dbFile = path.join(serverDir, 'data', 'app.db');
const dataImagesDir = path.join(serverDir, 'data', 'images');
const { installed: prismaInstalled } = getPaths(__dirname);

process.env.JWT_SECRET ??= 'change-me-in-production';
if (process.env.DATA_DIR && process.env.DATA_DIR !== dataImagesDir) {
  log(`ignoruję DATA_DIR z panelu (${process.env.DATA_DIR}) → ${dataImagesDir}`);
}
process.env.DATA_DIR = dataImagesDir;
process.env.DATABASE_URL = `file:${dbFile}`;

function ensurePrismaClient() {
  const forceRestoreBundled =
    process.env.FPA_SKIP_POSTINSTALL === '1' || process.env.NODE_ENV === 'production';

  if (!forceRestoreBundled && fs.existsSync(path.join(prismaInstalled, 'index.js'))) {
    log('Prisma client: node_modules/.prisma/client');
    return;
  }

  restoreBundledPrismaClient(__dirname, log);
}

function logDbAccess() {
  try {
    const stat = fs.statSync(dbFile);
    fs.accessSync(dbFile, fs.constants.R_OK);
    log(`db size=${stat.size} readable=true`);
    try {
      fs.accessSync(dbFile, fs.constants.W_OK);
      log('db writable=true');
    } catch {
      log('db writable=false');
    }
  } catch (err) {
    log(`db access check failed: ${err.message}`);
  }
}

log('start');
log(`cwd=${process.cwd()}`);
log(`root=${__dirname}`);
log(`UV_THREADPOOL_SIZE=${process.env.UV_THREADPOOL_SIZE}`);
log(`node=${process.version} openssl=${process.versions.openssl || '(unknown)'} platform=${process.platform}`);
log(`DATABASE_URL=${process.env.DATABASE_URL}`);
log(`db exists=${fs.existsSync(dbFile)}`);
log(`PORT=${process.env.PORT || '(unset, default 3000)'}`);
log(`NODE_ENV=${process.env.NODE_ENV || '(unset)'}`);

fs.mkdirSync(dataImagesDir, { recursive: true });
log(`DATA_DIR=${dataImagesDir}`);
try {
  const subdirs = fs
    .readdirSync(dataImagesDir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name);
  log(`DATA_DIR subdirs (${subdirs.length}): ${subdirs.slice(0, 10).join(', ') || '(pusty)'}`);
} catch (err) {
  log(`DATA_DIR listing failed: ${err.message}`);
}

if (!fs.existsSync(dbFile)) {
  fail('Brak apps/server/data/app.db w paczce. Uzyj najnowszego ZIP z npm run package:hostinger.');
}

if (!fs.existsSync(serverEntry)) {
  fail(`Brak ${serverEntry}. Uruchom npm run package:hostinger lokalnie i wgraj nowa paczke.`);
}

logDbAccess();

try {
  ensurePrismaClient();
  log('loading API…');
  require(serverEntry);
  httpReady = true;
  log('API module loaded');
} catch (err) {
  fail(`Nie udalo sie uruchomic API (${serverEntry})`, err);
}
