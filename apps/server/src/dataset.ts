import fs from 'node:fs';
import path from 'node:path';
import AdmZip from 'adm-zip';
import { prisma } from './db';
import { config } from './config';
import { dataDir, isInsideDataDir } from './dataPaths';
import { HttpError } from './http';

const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.bmp', '.gif']);

const ORIGINAL_NAMES = new Set(['original', 'orig', 'source', 'src', 'real', 'a']);
const MODIFIED_NAMES = new Set(['modified', 'mod', 'distorted', 'fake', 'edited', 'gen', 'b']);

interface RawPair {
  original: string; // path relative to DATA_DIR (posix)
  modified: string;
  order?: number;
  metadata?: Record<string, unknown>;
}

function toRelPosix(absPath: string): string {
  return path.relative(dataDir, absPath).split(path.sep).join('/');
}

function listImagesRecursive(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (IMAGE_EXT.has(path.extname(entry.name).toLowerCase())) out.push(full);
    }
  };
  walk(dir);
  return out;
}

// Convention-based pairing.
// Matches files whose names share a base id and differ by a known suffix:
//   <id>_original.png  +  <id>_modified.png  (or _distorted / _fake / _edited)
const ORIGINAL_RE = /^(.*?)[._-](orig|original|src|real|a)$/i;
const MODIFIED_RE = /^(.*?)[._-](mod|modified|distorted|fake|edited|gen|b)$/i;

function pairByConvention(images: string[]): RawPair[] {
  const originals = new Map<string, string>();
  const modifieds = new Map<string, string>();
  for (const img of images) {
    const base = path.basename(img, path.extname(img));
    const o = ORIGINAL_RE.exec(base);
    const m = MODIFIED_RE.exec(base);
    if (o) originals.set(o[1].toLowerCase(), img);
    else if (m) modifieds.set(m[1].toLowerCase(), img);
  }
  const pairs: RawPair[] = [];
  let order = 0;
  for (const [key, original] of originals) {
    const modified = modifieds.get(key);
    if (modified) {
      pairs.push({ original: toRelPosix(original), modified: toRelPosix(modified), order: order++ });
    }
  }
  return pairs.sort((a, b) => a.original.localeCompare(b.original));
}

function parseManifest(manifestPath: string, datasetDir: string): RawPair[] {
  const ext = path.extname(manifestPath).toLowerCase();
  const raw = fs.readFileSync(manifestPath, 'utf-8');
  const resolveRel = (p: string): string => {
    const abs = path.isAbsolute(p) ? p : path.resolve(datasetDir, p);
    return toRelPosix(abs);
  };
  if (ext === '.json') {
    const data = JSON.parse(raw);
    const arr: any[] = Array.isArray(data) ? data : (data.pairs ?? []);
    return arr.map((row, i) => ({
      original: resolveRel(row.original ?? row.orig ?? row.src),
      modified: resolveRel(row.modified ?? row.distorted ?? row.fake ?? row.edited),
      order: row.order ?? i,
      metadata: row.metadata,
    }));
  }
  if (ext === '.csv') {
    const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const header = lines[0].split(',').map((h) => h.trim().toLowerCase());
    const oi = header.findIndex((h) => ['original', 'orig', 'src'].includes(h));
    const mi = header.findIndex((h) => ['modified', 'distorted', 'fake', 'edited'].includes(h));
    if (oi < 0 || mi < 0) {
      throw new HttpError(400, 'Manifest CSV musi zawierac kolumny original i modified.');
    }
    return lines.slice(1).map((line, i) => {
      const cols = line.split(',');
      return {
        original: resolveRel(cols[oi].trim()),
        modified: resolveRel(cols[mi].trim()),
        order: i,
      };
    });
  }
  throw new HttpError(400, 'Nieobslugiwany format manifestu (uzyj .json lub .csv).');
}

// Folder-based pairing.
// Each (sub)directory that contains both an "original" and a "modified" image
// becomes one pair, e.g.:
//   00001/original.png + 00001/modified.png
//   00002/original.jpg + 00002/modified.jpg
function pairByFolder(rootDir: string): RawPair[] {
  const pairs: RawPair[] = [];

  const walk = (dir: string) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    let original: string | null = null;
    let modified: string | null = null;
    let meta: Record<string, unknown> | undefined;

    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      const ext = path.extname(entry.name).toLowerCase();
      const base = path.basename(entry.name, ext).toLowerCase();
      if (IMAGE_EXT.has(ext)) {
        if (ORIGINAL_NAMES.has(base)) original = full;
        else if (MODIFIED_NAMES.has(base)) modified = full;
      } else if (entry.name.toLowerCase() === 'meta.json') {
        try {
          meta = JSON.parse(fs.readFileSync(full, 'utf-8'));
        } catch {
          /* ignore malformed meta */
        }
      }
    }

    if (original && modified) {
      const folder = path.relative(rootDir, dir).split(path.sep).join('/') || '.';
      pairs.push({
        original: toRelPosix(original),
        modified: toRelPosix(modified),
        metadata: { folder, ...(meta ?? {}) },
      });
    }
  };

  walk(rootDir);

  // Natural sort by folder name (so 00001, 00002, ... 00010 order correctly).
  pairs.sort((a, b) =>
    String((a.metadata as any)?.folder ?? a.original).localeCompare(
      String((b.metadata as any)?.folder ?? b.original),
      undefined,
      { numeric: true },
    ),
  );
  pairs.forEach((p, i) => (p.order = i));
  return pairs;
}

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'dataset'
  );
}

// Safely extract a ZIP buffer into targetDir, guarding against zip-slip.
function extractZip(buffer: Buffer, targetDir: string): number {
  const zip = new AdmZip(buffer);
  let written = 0;
  for (const entry of zip.getEntries()) {
    if (entry.isDirectory) continue;
    // Strip leading path traversal segments, then verify the resolved path
    // stays inside the target directory.
    const safeName = path
      .normalize(entry.entryName)
      .replace(/^([/\\])+/, '')
      .replace(/^(\.\.([/\\]|$))+/, '');
    const dest = path.resolve(targetDir, safeName);
    if (dest !== targetDir && !dest.startsWith(targetDir + path.sep)) continue;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, entry.getData());
    written++;
  }
  return written;
}

export async function importDatasetFromZip(opts: { name: string; buffer: Buffer }) {
  const targetName = `${slugify(opts.name)}-${Date.now()}`;
  const targetDir = path.resolve(dataDir, targetName);
  if (!isInsideDataDir(targetDir)) {
    throw new HttpError(400, 'Nieprawidlowy katalog docelowy.');
  }
  fs.mkdirSync(targetDir, { recursive: true });

  const fileCount = extractZip(opts.buffer, targetDir);
  if (fileCount === 0) {
    fs.rmSync(targetDir, { recursive: true, force: true });
    throw new HttpError(400, 'Archiwum ZIP jest puste lub nie zawiera plikow.');
  }

  // Prefer folder-based pairing; fall back to filename convention.
  let rawPairs = pairByFolder(targetDir);
  if (rawPairs.length === 0) {
    rawPairs = pairByConvention(listImagesRecursive(targetDir));
  }
  rawPairs = rawPairs.filter((p) => {
    const o = path.resolve(dataDir, p.original);
    const m = path.resolve(dataDir, p.modified);
    return fs.existsSync(o) && fs.existsSync(m);
  });

  if (rawPairs.length === 0) {
    fs.rmSync(targetDir, { recursive: true, force: true });
    throw new HttpError(
      400,
      'Nie znaleziono par w archiwum. Oczekiwana struktura: katalog na pare (np. 00001) z plikami original.* i modified.*.',
    );
  }

  return prisma.dataset.create({
    data: {
      name: opts.name,
      rootDir: toRelPosix(targetDir),
      manifestSource: null,
      pairs: {
        create: rawPairs.map((p) => ({
          originalPath: p.original,
          modifiedPath: p.modified,
          order: p.order ?? 0,
          metadata: p.metadata ? JSON.stringify(p.metadata) : null,
        })),
      },
    },
    include: { _count: { select: { pairs: true } } },
  });
}

export async function importDataset(opts: {
  name: string;
  subdir?: string;
  manifest?: string;
}) {
  const datasetDir = path.resolve(dataDir, opts.subdir ?? '.');
  if (!isInsideDataDir(datasetDir)) {
    throw new HttpError(400, 'Katalog poza dozwolonym DATA_DIR.');
  }
  if (!fs.existsSync(datasetDir)) {
    throw new HttpError(400, `Katalog danych nie istnieje: ${datasetDir}`);
  }

  let rawPairs: RawPair[];
  let manifestSource: string | null = null;
  if (opts.manifest) {
    const manifestPath = path.resolve(datasetDir, opts.manifest);
    if (!fs.existsSync(manifestPath)) {
      throw new HttpError(400, `Manifest nie istnieje: ${manifestPath}`);
    }
    rawPairs = parseManifest(manifestPath, datasetDir);
    manifestSource = toRelPosix(manifestPath);
  } else {
    rawPairs = pairByConvention(listImagesRecursive(datasetDir));
  }

  // Verify both files exist.
  rawPairs = rawPairs.filter((p) => {
    const o = path.resolve(dataDir, p.original);
    const m = path.resolve(dataDir, p.modified);
    return fs.existsSync(o) && fs.existsSync(m);
  });

  if (rawPairs.length === 0) {
    throw new HttpError(
      400,
      'Nie znaleziono zadnej pary obrazow. Sprawdz konwencje nazw (np. id_original / id_modified) lub manifest.',
    );
  }

  const dataset = await prisma.dataset.create({
    data: {
      name: opts.name,
      rootDir: toRelPosix(datasetDir) || '.',
      manifestSource,
      pairs: {
        create: rawPairs.map((p) => ({
          originalPath: p.original,
          modifiedPath: p.modified,
          order: p.order ?? 0,
          metadata: p.metadata ? JSON.stringify(p.metadata) : null,
        })),
      },
    },
    include: { _count: { select: { pairs: true } } },
  });

  return dataset;
}
