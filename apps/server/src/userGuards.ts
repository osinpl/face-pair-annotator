import { prisma } from './db';
import { HttpError } from './http';
import type { Role } from '@fpa/shared';

async function countActiveAdmins(excludeUserId?: string): Promise<number> {
  return prisma.user.count({
    where: {
      role: 'ADMIN',
      active: true,
      ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
    },
  });
}

/** Block demotion/deactivation of the last active admin. */
export async function assertCanRemoveAdminCapacity(
  userId: string,
  nextRole?: Role,
  nextActive?: boolean,
): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new HttpError(404, 'Uzytkownik nie istnieje.');

  const losingAdmin =
    user.role === 'ADMIN' &&
    user.active &&
    ((nextActive !== undefined && !nextActive) || (nextRole !== undefined && nextRole !== 'ADMIN'));

  if (!losingAdmin) return;

  const others = await countActiveAdmins(userId);
  if (others === 0) {
    throw new HttpError(409, 'Nie mozna usunac ostatniego aktywnego administratora.');
  }
}
