import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { dataDir, resolveDataFile } from '../dataPaths';

export const imagesRouter = Router();

function verifyImageToken(req: { headers: { authorization?: string }; query: Record<string, unknown> }): boolean {
  const header = req.headers.authorization;
  const headerToken = header?.startsWith('Bearer ') ? header.slice(7) : null;
  const token = headerToken ?? (typeof req.query.token === 'string' ? req.query.token : null);
  if (!token) return false;
  try {
    jwt.verify(token, config.jwtSecret);
    return true;
  } catch {
    return false;
  }
}

function serveImage(
  req: { params: Record<string, string>; headers: { authorization?: string }; query: Record<string, unknown> },
  res: { status: (code: number) => { json: (body: unknown) => void }; setHeader: (k: string, v: string) => void; sendFile: (p: string) => void },
): void {
  if (!verifyImageToken(req)) {
    res.status(401).json({ error: 'Brak tokenu.' });
    return;
  }

  const rel = decodeURIComponent(req.params[0] ?? '');
  const abs = resolveDataFile(rel);
  if (!abs) {
    // eslint-disable-next-line no-console
    console.warn(`[fpa] image not found: rel=${rel} dataDir=${dataDir}`);
    res.status(404).json({ error: 'Nie znaleziono obrazu.' });
    return;
  }

  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.sendFile(abs);
}

// Primary route — avoids Hostinger/nginx treating `/images/*` as static files.
imagesRouter.get('/*', (req, res) => serveImage(req, res));
