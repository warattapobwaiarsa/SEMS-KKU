import { User, UserRole } from '../generated/prisma/client';
import { hashPassword } from '../common/crypto.util';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

interface UserSessionUpsertArgs {
  where: { userId: number };
  update: { sessionId: string };
  create: { sessionId: string };
}

function createPrismaMock() {
  const tx = {
    userSession: {
      upsert: jest.fn<Promise<void>, [UserSessionUpsertArgs]>(),
    },
  };
  const prisma = {
    $transaction: jest.fn((callback: (transaction: typeof tx) => unknown) =>
      callback(tx),
    ),
    user: { findUnique: jest.fn() },
    userSession: { deleteMany: jest.fn() },
  };
  return { prisma, tx };
}

describe('AuthService password login', () => {
  const userBase = {
    id: 7,
    email: 'user@kku.ac.th',
    name: 'Test User',
    role: UserRole.EVALUATOR,
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  it('normalizes email and replaces the user session after a valid login', async () => {
    const { prisma, tx } = createPrismaMock();
    prisma.user.findUnique.mockResolvedValue({
      ...userBase,
      passwordHash: await hashPassword('correct-password'),
    } satisfies User);
    const service = new AuthService(prisma as unknown as PrismaService);

    const result = await service.loginWithPassword({
      email: '  USER@KKU.AC.TH ',
      password: 'correct-password',
    });

    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { email: 'user@kku.ac.th' },
    });
    const upsertCall = tx.userSession.upsert.mock.calls[0]?.[0];
    expect(upsertCall).toMatchObject({
      where: { userId: 7 },
      update: { sessionId: result.sessionId },
      create: { sessionId: result.sessionId },
    });
    expect(result.sessionId).toMatch(/^[a-f0-9]{64}$/);
    expect(result.user.id).toBe(7);
  });

  it('rejects unknown users and incorrect passwords with the same error', async () => {
    const { prisma } = createPrismaMock();
    const service = new AuthService(prisma as unknown as PrismaService);

    prisma.user.findUnique.mockResolvedValue(null);
    await expect(
      service.loginWithPassword({
        email: 'missing@kku.ac.th',
        password: 'wrong-password',
      }),
    ).rejects.toMatchObject({ errorCode: 'INVALID_CREDENTIALS' });

    prisma.user.findUnique.mockResolvedValue({
      ...userBase,
      passwordHash: await hashPassword('correct-password'),
    });
    await expect(
      service.loginWithPassword({
        email: userBase.email,
        password: 'wrong-password',
      }),
    ).rejects.toMatchObject({ errorCode: 'INVALID_CREDENTIALS' });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects inactive users and does not create a session', async () => {
    const { prisma } = createPrismaMock();
    prisma.user.findUnique.mockResolvedValue({
      ...userBase,
      isActive: false,
      passwordHash: await hashPassword('correct-password'),
    });
    const service = new AuthService(prisma as unknown as PrismaService);

    await expect(
      service.loginWithPassword({
        email: userBase.email,
        password: 'correct-password',
      }),
    ).rejects.toMatchObject({ errorCode: 'ACCOUNT_DEACTIVATED' });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('keeps SSO unavailable until provider configuration exists', async () => {
    const { prisma } = createPrismaMock();
    const service = new AuthService(prisma as unknown as PrismaService);

    await expect(
      service.loginWithSso({
        email: userBase.email,
        code: 'authorization-code',
      }),
    ).rejects.toMatchObject({ errorCode: 'SSO_PROVIDER_NOT_CONFIGURED' });
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });
});
