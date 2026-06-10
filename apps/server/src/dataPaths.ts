import fs from 'node:fs';
import path from 'node:path';
import { config } from './config';

export const dataDir = path.resolve(config.dataDir);

function entryNameMatches(name: string, expected: string): boolean {
  return name === expected || name.toLowerCase() === expected.toLowerCase();
}

// Resolve a DATA_DIR-relative path, tolerating case differences on Linux hosts.
export function resolveDataFile(rel: string): string | null {
  const normalized = rel.replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length === 0) return null;

  let current = dataDir;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]!;
    const isLast = i === parts.length - 1;
    let entries: string[];
    try {
      entries = fs.readdirSync(current);
    } catch {
      return null;
    }
    const hit = entries.find((name) => entryNameMatches(name, part));
    if (!hit) return null;
    const next = path.join(current, hit);
    if (isLast) {
      try {
        return fs.statSync(next).isFile() ? next : null;
      } catch {
        return null;
      }
    }
    try {
      if (!fs.statSync(next).isDirectory()) return null;
    } catch {
      return null;
    }
    current = next;
  }
  return null;
}

export function isInsideDataDir(abs: string): boolean {
  const resolved = path.resolve(abs);
  return resolved === dataDir || resolved.startsWith(dataDir + path.sep);
}

export function listDataSubdirs(limit = 20): string[] {
  try {
    return fs
      .readdirSync(dataDir, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .slice(0, limit);
  } catch {
    return [];
  }
}
