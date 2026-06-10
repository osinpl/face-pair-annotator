'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const { REQUIRED_LINUX_ENGINES, validateBundledClient } = require('./restore-prisma-client');
const { verifyNoBetterSqlite3 } = require('./verify-no-better-sqlite3');

const bundledClientDir = path.join(root, 'apps/server/prisma-generated/client');
const installedClientDir = path.join(root, 'node_modules/.prisma/client');

function trySyncBundledFromInstalled() {
  if (validateBundledClient(bundledClientDir).ok) return;
  const installedValidation = validateBundledClient(installedClientDir);
  if (!installedValidation.ok) return;
  fs.rmSync(path.join(root, 'apps/server/prisma-generated'), { recursive: true, force: true });
  fs.mkdirSync(bundledClientDir, { recursive: true });
  fs.cpSync(installedClientDir, bundledClientDir, { recursive: true });
}

trySyncBundledFromInstalled();

const bannedDeps = verifyNoBetterSqlite3(root);
if (bannedDeps.length) {
  // eslint-disable-next-line no-console
  console.error('[fpa] Zabronione zaleznosci better-sqlite3 — zbuduj paczke po npm install bez nich:');
  bannedDeps.forEach((v) => console.error(`  - ${v}`));
  process.exit(1);
}

const required = [
  'server.js',
  'package.json',
  'apps/server/dist/index.js',
  'apps/web/dist/index.html',
  'packages/shared/dist/index.js',
  'config/task-schema.json',
  'apps/server/prisma/schema.prisma',
  'apps/server/prisma/migrations/migration_lock.toml',
  'apps/server/prisma-generated/client/index.js',
  'apps/server/data/app.db',
];

const missing = required.filter((rel) => !fs.existsSync(path.join(root, rel)));
const missingEngines = REQUIRED_LINUX_ENGINES.filter(
  (engine) => !fs.existsSync(path.join(bundledClientDir, engine)),
);

if (missing.length || missingEngines.length) {
  // eslint-disable-next-line no-console
  console.error('[fpa] Brak pre-built plików w paczce:');
  missing.forEach((f) => console.error(`  - ${f}`));
  missingEngines.forEach((engine) =>
    console.error(`  - apps/server/prisma-generated/client/${engine}`),
  );
  process.exit(1);
}

// Hostinger "Output directory" = dist/ — frontend trafia bezpośrednio do dist/ (nie dist/web).
const outDist = path.join(root, 'dist');
fs.rmSync(outDist, { recursive: true, force: true });
fs.mkdirSync(outDist, { recursive: true });

fs.cpSync(path.join(root, 'apps/web/dist'), outDist, { recursive: true });

// Fallback entry when hPanel points inside dist/ (some presets expect entry there).
fs.writeFileSync(
  path.join(outDist, 'server.js'),
  `'use strict';\n// eslint-disable-next-line no-console\nconsole.log('[fpa] dist/server.js shim');\nrequire('../server.js');\n`,
);

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const startScript = pkg.scripts?.start ?? '';
if (!startScript.endsWith('node server.js')) {
  // eslint-disable-next-line no-console
  console.error('[fpa] package.json scripts.start must end with "node server.js", got:', startScript);
  process.exit(1);
}
if (pkg.main !== 'server.js') {
  // eslint-disable-next-line no-console
  console.error('[fpa] package.json main must be "server.js", got:', pkg.main);
  process.exit(1);
}

fs.writeFileSync(
  path.join(outDist, 'deploy-manifest.json'),
  JSON.stringify(
    {
      ok: true,
      fpaRoot: '.',
      serverEntry: 'server.js',
      serverEntryFallback: 'dist/server.js',
      startScript,
      apiDist: 'apps/server/dist/index.js',
      webDist: 'dist',
      note: 'Frontend: dist/index.html + dist/assets/. API: server.js w katalogu glownym (lub dist/server.js jako shim).',
    },
    null,
    2,
  ),
);

// eslint-disable-next-line no-console
console.log('[fpa] deploy build OK');
// eslint-disable-next-line no-console
console.log('[fpa] verified:', required.join(', '));
// eslint-disable-next-line no-console
console.log('[fpa] dist/index.html:', fs.existsSync(path.join(outDist, 'index.html')));
