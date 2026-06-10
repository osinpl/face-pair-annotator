#!/usr/bin/env bash
# Build and pack the app for Hostinger Node.js Web App upload.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIST="$ROOT/dist"
NAME="face-pair-annotator-hostinger"
STAGE="$(mktemp -d "${TMPDIR:-/tmp}/fpa-hostinger.XXXXXX")"

cleanup() {
  rm -rf "$STAGE"
}
trap cleanup EXIT

cd "$ROOT"

echo "==> Building for Hostinger (same-origin API)…"
VITE_API_URL= npm run build:hostinger
echo "==> Generating Prisma client (binaryTargets: debian-openssl-1.1.x + 3.0.x)…"
npm run db:generate --workspace @fpa/server
echo "==> Preparing SQLite (migrate + seed, lokalnie — bez subprocess na serwerze)…"
node scripts/prepare-hostinger-db.js
echo "==> Bundling Prisma client (bez prisma generate na serwerze)…"
node scripts/copy-prisma-client-for-hostinger.js
echo "==> Weryfikacja: brak better-sqlite3 w zaleznosciach…"
node scripts/verify-no-better-sqlite3.js
echo "==> Staging runtime node_modules (bez kompilacji na serwerze)…"
node scripts/bundle-hostinger-node-modules.js
node scripts/hostinger-build.js

echo "==> Staging files…"
rsync -a \
  --exclude 'node_modules/' \
  --exclude '.git/' \
  --exclude '.env' \
  --exclude '.env.*' \
  --exclude 'apps/server/.env' \
  --exclude 'dist/face-pair-annotator-hostinger.zip' \
  --exclude 'dist/face-pair-annotator-hostinger.tar.gz' \
  --exclude 'dist/face-pair-annotator-hostinger.tgz' \
  --exclude 'dist/face-pair-annotator-hostinger-staging/' \
  --exclude 'dist/*.zip' \
  --exclude 'dist/*.tar.gz' \
  --exclude 'dist/*.tgz' \
  --exclude '.DS_Store' \
  --exclude 'apps/web/.vite/' \
  --exclude '*.log' \
  --exclude 'aritificial_pairs.zip' \
  "$ROOT/" "$STAGE/"

echo "==> Merging bundled runtime node_modules…"
mkdir -p "$STAGE/node_modules"
rsync -a "$ROOT/.hostinger-stage/node_modules/" "$STAGE/node_modules/"

cat > "$STAGE/.npmrc" <<'EOF'
# Paczka Hostinger — bez kompilacji natywnych addonów na serwerze (glibc/make).
ignore-scripts=true
EOF

mkdir -p "$DIST"
rm -f "$DIST/${NAME}.zip" "$DIST/${NAME}.tar.gz" "$DIST/${NAME}.tgz"

echo "==> Creating archives in $DIST …"

COPYFILE_DISABLE=1 tar -czf "$DIST/${NAME}.tar.gz" -C "$STAGE" .
cp "$DIST/${NAME}.tar.gz" "$DIST/${NAME}.tgz"

if command -v zip >/dev/null 2>&1; then
  (cd "$STAGE" && zip -rq "$DIST/${NAME}.zip" .)
else
  echo "WARN: zip not found — only .tar.gz / .tgz created"
fi

echo ""
echo "Done:"
ls -lh "$DIST/${NAME}."* 2>/dev/null || ls -lh "$DIST/${NAME}"* 2>/dev/null || true
echo ""
echo "Hostinger settings:"
echo "  Framework:      Other (NOT React/Vite)"
echo "  Install command: npm install --ignore-scripts"
echo "  Build command:  npm run build"
echo "  Output dir:     dist"
echo "  Entry file:     server.js  (fallback: dist/server.js)"
echo "  Root directory: ./"
echo "  Node version:   20.x"
echo "  Env: JWT_SECRET, FPA_SKIP_POSTINSTALL=1, UV_THREADPOOL_SIZE=1"
echo "  Usun z panelu: DATABASE_URL, RUN_SEED"
echo "  (ZIP zawiera .npmrc z ignore-scripts=true — bez kompilacji natywnych addonow)"
echo ""
echo "Po deployu w logach szukaj: [fpa] boot"
