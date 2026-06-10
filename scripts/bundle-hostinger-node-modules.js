'use strict';

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const stageModules = path.join(root, '.hostinger-stage', 'node_modules');

const EXTRA = [
  '@fpa/shared',
  'prisma',
  '@prisma/client',
  '.prisma',
];

function collectRuntimePackageNames() {
  const names = new Set(EXTRA);
  let json;
  try {
    json = execFileSync('npm', ['ls', '--omit=dev', '--all', '--json'], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
    });
  } catch (err) {
    if (!err.stdout) throw err;
    json = err.stdout;
  }
  const tree = JSON.parse(json);
  function walk(deps) {
    if (!deps || typeof deps !== 'object') return;
    for (const [pkgName, dep] of Object.entries(deps)) {
      names.add(pkgName);
      if (dep?.dependencies) walk(dep.dependencies);
    }
  }
  const serverTree = tree.dependencies?.['@fpa/server'];
  if (!serverTree?.dependencies) {
    console.error('[fpa] Brak drzewa zależności @fpa/server — uruchom npm install');
    process.exit(1);
  }
  walk(serverTree.dependencies);
  if (tree.dependencies?.prisma) names.add('prisma');
  names.delete('typescript');
  return [...names].sort();
}

function copyPackage(name) {
  const src = path.join(root, 'node_modules', name);
  if (!fs.existsSync(src)) {
    // eslint-disable-next-line no-console
    console.warn(`[fpa] skip node_modules/${name} (brak w hoiscie — workspace root?)`);
    return;
  }
  const dest = path.join(stageModules, name);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(src, dest, { recursive: true });
}

fs.rmSync(path.join(root, '.hostinger-stage'), { recursive: true, force: true });
fs.mkdirSync(stageModules, { recursive: true });

const names = collectRuntimePackageNames();
let copied = 0;
for (const name of names) {
  const dest = path.join(stageModules, name);
  const before = fs.existsSync(dest);
  copyPackage(name);
  if (fs.existsSync(dest) && !before) copied += 1;
  if (fs.existsSync(dest)) {
    // eslint-disable-next-line no-console
    console.log(`[fpa] bundled node_modules/${name}`);
  }
}

// eslint-disable-next-line no-console
console.log(`[fpa] ${copied} runtime packages staged at ${stageModules}`);
