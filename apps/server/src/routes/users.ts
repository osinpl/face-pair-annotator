import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { authMiddleware, requireRole } from '../auth';
import { asyncHandler, HttpError } from '../http';
import {
  createUserSchema,
  resetPasswordSchema,
  setActiveSchema,
  updateUserSchema,
} from '../validation';
import { toUserDTO } from '../mappers';
import { assertCanRemoveAdminCapacity } from '../userGuards';

export const usersRouter = Router();

usersRouter.use(authMiddleware);

function handleUniqueEmail(err: unknown): never {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    throw new HttpError(409, 'Email jest juz zajety.');
  }
  throw err;
}

usersRouter.get(
  '/',
  requireRole('ADMIN', 'REVIEWER'),
  asyncHandler(async (req, res) => {
    const isAdmin = req.user!.role === 'ADMIN';
    const users = await prisma.user.findMany({
      where: isAdmin ? undefined : { active: true },
      orderBy: { name: 'asc' },
    });
    res.json(users.map(toUserDTO));
  }),
);

usersRouter.post(
  '/',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const body = createUserSchema.parse(req.body);
    const passwordHash = await bcrypt.hash(body.password, 10);
    try {
      const user = await prisma.user.create({
        data: {
          email: body.email,
          name: body.name,
          role: body.role,
          passwordHash,
          active: true,
        },
      });
      res.status(201).json(toUserDTO(user));
    } catch (err) {
      handleUniqueEmail(err);
    }
  }),
);

usersRouter.patch(
  '/:id',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    const body = updateUserSchema.parse(req.body);
    await assertCanRemoveAdminCapacity(id, body.role);

    try {
      const user = await prisma.user.update({
        where: { id },
        data: {
          ...(body.email !== undefined ? { email: body.email } : {}),
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.role !== undefined ? { role: body.role } : {}),
        },
      });
      res.json(toUserDTO(user));
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
        throw new HttpError(404, 'Uzytkownik nie istnieje.');
      }
      handleUniqueEmail(err);
    }
  }),
);

usersRouter.patch(
  '/:id/password',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    const { password } = resetPasswordSchema.parse(req.body);
    const passwordHash = await bcrypt.hash(password, 10);
    try {
      await prisma.user.update({
        where: { id },
        data: { passwordHash },
      });
      res.status(204).send();
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
        throw new HttpError(404, 'Uzytkownik nie istnieje.');
      }
      throw err;
    }
  }),
);

usersRouter.patch(
  '/:id/active',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    const { active } = setActiveSchema.parse(req.body);

    if (id === req.user!.id && !active) {
      throw new HttpError(409, 'Nie mozesz dezaktywowac wlasnego konta.');
    }

    await assertCanRemoveAdminCapacity(id, undefined, active);

    try {
      const user = await prisma.user.update({
        where: { id },
        data: { active },
      });
      res.json(toUserDTO(user));
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
        throw new HttpError(404, 'Uzytkownik nie istnieje.');
      }
      throw err;
    }
  }),
);
