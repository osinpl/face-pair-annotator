'use strict';

const fs = require('node:fs');
const path = require('node:path');

const BANNED = ['better-sqlite3', '@prisma/adapter-better-sqlite3'];

function collectPackageJsonFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectPackageJsonFiles(full, out);
      continue;
    }
    if (entry.name === 'package.json') out.push(full);
  }
  return out;
}

function checkPackageJson(file, violations) {
  const rel = path.relative(process.cwd(), file);
  let pkg;
  try {
    pkg = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    violations.push(`${rel}: nie mozna odczytac (${err.message})`);
    return;
  }
  for (const section of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
    const deps = pkg[section];
    if (!deps || typeof deps !== 'object') continue;
    for (const name of BANNED) {
      if (Object.prototype.hasOwnProperty.call(deps, name)) {
        violations.push(`${rel}: ${section} zawiera "${name}"`);
      }
    }
  }
}

function checkPackageLock(lockPath, violations) {
  if (!fs.existsSync(lockPath)) return;
  const rel = path.relative(process.cwd(), lockPath);
  const content = fs.readFileSync(lockPath, 'utf8');
  for (const name of BANNED) {
    const needle = `"node_modules/${name}"`;
    if (content.includes(needle)) {
      violations.push(`${rel}: zawiera ${needle}`);
    }
  }
}

function verifyNoBetterSqlite3(root = path.join(__dirname, '..')) {
  const violations = [];
  for (const file of collectPackageJsonFiles(root)) {
    checkPackageJson(file, violations);
  }
  checkPackageLock(path.join(root, 'package-lock.json'), violations);
  return violations;
}

function main() {
  const root = path.join(__dirname, '..');
  const violations = verifyNoBetterSqlite3(root);
  if (violations.length) {
    // eslint-disable-next-line no-console
    console.error('[fpa] Zabronione zaleznos better-sqlite3 w paczce:');
    violations.forEach((v) => console.error(`  - ${v}`));
    process.exit(1);
  }
  // eslint-disable-next-line no-console
  console.log('[fpa] verify: brak better-sqlite3 / @prisma/adapter-better-sqlite3 w package*.json i lockfile');
}

if (require.main === module) {
  main();
}

module.exports = { verifyNoBetterSqlite3, BANNED };
