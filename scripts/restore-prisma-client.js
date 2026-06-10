'use strict';

const fs = require('node:fs');
const path = require('node:path');

const BUNDLED_REL = 'apps/server/prisma-generated/client';
const REQUIRED_LINUX_ENGINES = [
  'libquery_engine-debian-openssl-1.1.x.so.node',
  'libquery_engine-debian-openssl-3.0.x.so.node',
];

function getPaths(root) {
  return {
    bundled: path.join(root, BUNDLED_REL),
    installed: path.join(root, 'node_modules', '.prisma', 'client'),
  };
}

function findLinuxEngines(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter(
      (name) => name.startsWith('libquery_engine-debian-openssl-') && name.endsWith('.so.node'),
    )
    .sort();
}

function validateBundledClient(bundled) {
  const indexJs = path.join(bundled, 'index.js');
  if (!fs.existsSync(indexJs)) {
    return { ok: false, missing: [`${BUNDLED_REL}/index.js`] };
  }

  const present = new Set(findLinuxEngines(bundled));
  const missing = REQUIRED_LINUX_ENGINES.filter((engine) => !present.has(engine));
  if (missing.length) {
    return {
      ok: false,
      missing: missing.map((engine) => `${BUNDLED_REL}/${engine}`),
    };
  }

  return { ok: true, engines: REQUIRED_LINUX_ENGINES.filter((engine) => present.has(engine)) };
}

function chmodEngines(clientDir) {
  for (const name of findLinuxEngines(clientDir)) {
    try {
      fs.chmodSync(path.join(clientDir, name), 0o755);
    } catch {
      /* ignore on read-only FS */
    }
  }
}

function purgePrismaModuleCache() {
  for (const key of Object.keys(require.cache)) {
    if (key.includes(`${path.sep}@prisma${path.sep}`) || key.includes(`${path.sep}.prisma${path.sep}`)) {
      delete require.cache[key];
    }
  }
}

function preferredEngineOrder() {
  const override = process.env.FPA_PRISMA_ENGINE?.trim();
  if (override === '3.0' || override === '3') {
    return REQUIRED_LINUX_ENGINES.filter((e) => e.includes('openssl-3.0'));
  }
  if (override === '1.1' || override === '1') {
    return REQUIRED_LINUX_ENGINES.filter((e) => e.includes('openssl-1.1'));
  }

  const openssl = process.versions.openssl || '';
  if (openssl.startsWith('3.')) {
    return [
      'libquery_engine-debian-openssl-3.0.x.so.node',
      'libquery_engine-debian-openssl-1.1.x.so.node',
    ];
  }
  if (openssl.startsWith('1.1.')) {
    return [
      'libquery_engine-debian-openssl-1.1.x.so.node',
      'libquery_engine-debian-openssl-3.0.x.so.node',
    ];
  }
  return [...REQUIRED_LINUX_ENGINES];
}

function withTimeout(promise, ms, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout:${label}:${ms}ms`)), ms);
    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

async function probePrismaEngine(installed, log = () => {}) {
  const available = findLinuxEngines(installed);
  if (available.length === 0) {
    log('engine probe skipped (brak silnikow linux — lokalny dev)');
    return null;
  }

  const order = preferredEngineOrder().filter((engine) => available.includes(engine));
  log(`openssl=${process.versions.openssl || '(unknown)'}`);
  log(`engine probe order: ${order.join(', ')}`);

  for (const engine of order) {
    const enginePath = path.join(installed, engine);
    if (!fs.existsSync(enginePath)) {
      log(`engine skip (missing): ${engine}`);
      continue;
    }

    process.env.PRISMA_CLIENT_ENGINE_TYPE = 'library';
    process.env.PRISMA_QUERY_ENGINE_LIBRARY = enginePath;
    purgePrismaModuleCache();

    log(`engine probe: ${engine}`);
    try {
      // eslint-disable-next-line global-require
      const { PrismaClient } = require('@prisma/client');
      const client = new PrismaClient();
      await withTimeout(client.$queryRawUnsafe('SELECT 1'), 12_000, engine);
      await client.$disconnect();
      log(`engine ok: ${engine}`);
      return engine;
    } catch (err) {
      log(`engine failed: ${engine} — ${err.message}`);
    }
  }

  throw new Error(
    'Zaden silnik Prisma nie odpowiedzial. Ustaw FPA_PRISMA_ENGINE=3.0 lub 1.1 w panelu hostingu.',
  );
}

function restoreBundledPrismaClient(root, log = () => {}) {
  const { bundled, installed } = getPaths(root);
  const validation = validateBundledClient(bundled);
  if (!validation.ok) {
    throw new Error(
      `Brak kompletnego Prisma client w paczce. Brakuje: ${validation.missing.join(', ')}. Uzyj najnowszego ZIP z npm run package:hostinger.`,
    );
  }

  fs.mkdirSync(path.dirname(installed), { recursive: true });
  fs.rmSync(installed, { recursive: true, force: true });
  fs.cpSync(bundled, installed, { recursive: true });
  chmodEngines(installed);

  log(`Prisma client: restored from ${BUNDLED_REL}`);
  log('Prisma engines:');
  for (const engine of validation.engines) {
    log(`- ${engine}`);
  }
  return { installed, engines: validation.engines };
}

module.exports = {
  BUNDLED_REL,
  REQUIRED_LINUX_ENGINES,
  getPaths,
  findLinuxEngines,
  validateBundledClient,
  restoreBundledPrismaClient,
  probePrismaEngine,
};
