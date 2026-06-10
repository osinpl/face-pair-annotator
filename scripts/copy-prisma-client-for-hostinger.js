'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { REQUIRED_LINUX_ENGINES, validateBundledClient } = require('./restore-prisma-client');

const root = path.join(__dirname, '..');
const src = path.join(root, 'node_modules', '.prisma', 'client');
const dest = path.join(root, 'apps', 'server', 'prisma-generated', 'client');

if (!fs.existsSync(path.join(src, 'index.js'))) {
  // eslint-disable-next-line no-console
  console.error(
    '[fpa] Brak node_modules/.prisma/client — uruchom: npm install && npm run db:generate --workspace @fpa/server',
  );
  process.exit(1);
}

fs.rmSync(path.join(root, 'apps', 'server', 'prisma-generated'), { recursive: true, force: true });
fs.mkdirSync(dest, { recursive: true });
fs.cpSync(src, dest, { recursive: true });

const validation = validateBundledClient(dest);
if (!validation.ok) {
  // eslint-disable-next-line no-console
  console.error('[fpa] Brak silnikow Prisma dla Linux w wygenerowanym kliencie.');
  validation.missing.forEach((file) => console.error(`  - ${file}`));
  // eslint-disable-next-line no-console
  console.error(
    `Dodaj binaryTargets ${JSON.stringify(['native', ...REQUIRED_LINUX_ENGINES.map((e) => e.replace('libquery_engine-', '').replace('.so.node', ''))])} w apps/server/prisma/schema.prisma i uruchom: npm run db:generate --workspace @fpa/server`,
  );
  process.exit(1);
}

// eslint-disable-next-line no-console
console.log(`[fpa] Prisma client bundled: ${dest}`);
validation.engines.forEach((engine) => {
  // eslint-disable-next-line no-console
  console.log(`[fpa]   - ${engine}`);
});
