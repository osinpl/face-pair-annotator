import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../db';
import { authMiddleware, signToken } from '../auth';
import { toUserDTO } from '../mappers';
import { OperationTimeoutError, withTimeout } from '../timing';
import type { AuthResponse } from '@fpa/shared';

export const authRouter = Router();

const LOGIN_DB_TIMEOUT_MS = 10_000;
const LOGIN_BCRYPT_TIMEOUT_MS = 10_000;

function loginLog(step: string, extra?: Record<string, unknown>): void {
  if (extra) {
    // eslint-disable-next-line no-console
    console.log(`[fpa] login: ${step}`, extra);
    return;
  }
  // eslint-disable-next-line no-console
  console.log(`[fpa] login: ${step}`);
}

const debugAuthEnabled =
  process.env.NODE_ENV !== 'production' || process.env.FPA_DEBUG_AUTH === '1';

if (debugAuthEnabled) {
  authRouter.get('/debug-users', async (req, res) => {
    try {
      const users = await withTimeout(
        prisma.user.findMany({
          select: { email: true, role: true },
          orderBy: { email: 'asc' },
        }),
        5_000,
        'debug-users:list',
      );
      res.json({ userCount: users.length, users });
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('[fpa] debug-users failed', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Nie udalo sie odczytac uzytkownikow.' });
      }
    }
  });
}

authRouter.post('/login', async (req, res) => {
  loginLog('request received', { method: req.method, path: req.path });

  try {
    loginLog('request body parsed', {
      hasBody: Boolean(req.body),
      contentType: req.headers['content-type'] ?? null,
    });

    const rawEmail = req.body?.email;
    const rawPassword = req.body?.password;

    if (typeof rawEmail !== 'string' || !rawEmail.trim()) {
      loginLog('validation failed: missing email');
      res.status(400).json({ error: 'Podaj adres email.' });
      return;
    }
    if (typeof rawPassword !== 'string' || !rawPassword) {
      loginLog('validation failed: missing password');
      res.status(400).json({ error: 'Podaj haslo.' });
      return;
    }

    const email = rawEmail.trim().toLowerCase();
    loginLog('email normalized', { email });

    loginLog('before Prisma user lookup');
    let user;
    try {
      user = await withTimeout(
        prisma.user.findUnique({ where: { email } }),
        LOGIN_DB_TIMEOUT_MS,
        'prisma.user.findUnique',
      );
    } catch (err) {
      if (err instanceof OperationTimeoutError) {
        loginLog('timeout during Prisma user lookup', { label: err.label });
        res.status(500).json({ error: 'Baza danych nie odpowiedziala w czasie. Sprobuj ponownie.' });
        return;
      }
      throw err;
    }
    loginLog('after Prisma user lookup', { found: Boolean(user) });

    if (!user) {
      loginLog('user not found');
      res.status(401).json({ error: 'Nieprawidlowy email lub haslo.' });
      return;
    }

    loginLog('before bcrypt compare');
    let passwordOk = false;
    try {
      passwordOk = await withTimeout(
        bcrypt.compare(rawPassword, user.passwordHash),
        LOGIN_BCRYPT_TIMEOUT_MS,
        'bcrypt.compare',
      );
    } catch (err) {
      if (err instanceof OperationTimeoutError) {
        loginLog('timeout during bcrypt compare', { label: err.label });
        res.status(500).json({ error: 'Weryfikacja hasla trwala zbyt dlugo. Sprobuj ponownie.' });
        return;
      }
      throw err;
    }
    loginLog('after bcrypt compare', { ok: passwordOk });

    if (!passwordOk) {
      loginLog('invalid password');
      res.status(401).json({ error: 'Nieprawidlowy email lub haslo.' });
      return;
    }

    if (!user.active) {
      loginLog('inactive account');
      res.status(403).json({ error: 'Konto jest nieaktywne.' });
      return;
    }

    loginLog('before sending response');
    const dto = toUserDTO(user);
    const token = signToken(dto);
    const response: AuthResponse = { token, user: dto };
    res.json(response);
    loginLog('response sent');
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[fpa] login: unhandled error', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Wewnetrzny blad serwera.' });
    }
  }
});

authRouter.get('/me', authMiddleware, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user || !user.active) {
      res.status(404).json({ error: 'Uzytkownik nie istnieje.' });
      return;
    }
    res.json(toUserDTO(user));
  } catch (err) {
    next(err);
  }
});
