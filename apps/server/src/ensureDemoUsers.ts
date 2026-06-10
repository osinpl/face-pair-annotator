import bcrypt from 'bcryptjs';
import { prisma } from './db';

const DEMO_USERS = [
  { email: 'admin@example.com', name: 'Admin', role: 'ADMIN' as const },
  { email: 'reviewer@example.com', name: 'Reviewer', role: 'REVIEWER' as const },
  { email: 'annotator@example.com', name: 'Annotator', role: 'ANNOTATOR' as const },
];

export async function ensureDemoUsers(): Promise<void> {
  const passwordHash = await bcrypt.hash('password', 10);
  const created: string[] = [];

  for (const demo of DEMO_USERS) {
    const existing = await prisma.user.findUnique({ where: { email: demo.email } });
    if (existing) continue;
    await prisma.user.create({
      data: {
        email: demo.email,
        name: demo.name,
        role: demo.role,
        passwordHash,
      },
    });
    created.push(demo.email);
  }

  if (created.length > 0) {
    // eslint-disable-next-line no-console
    console.log(`[fpa] seed: utworzono brakujacych uzytkownikow demo: ${created.join(', ')}`);
  }
}
