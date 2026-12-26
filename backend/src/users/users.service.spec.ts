import { UserRole } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UserExcelParserService } from './user-excel-parser.service';
import { UsersService } from './users.service';

function createPrismaMock() {
  const tx = {
    user: { update: jest.fn() },
    auditLog: { create: jest.fn() },
  };
  const prisma = {
    $transaction: jest.fn((callback: (transaction: typeof tx) => unknown) =>
      callback(tx),
    ),
    user: {
      findUnique: jest.fn(),
      count: jest.fn(),
    },
  };
  return { prisma, tx };
}

describe('UsersService account protection', () => {
  const activeAdmin = {
    id: 1,
    email: 'admin@kku.ac.th',
    name: 'Admin',
    role: UserRole.ADMIN,
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  it('rejects duplicate email before hashing or creating a user', async () => {
    const { prisma } = createPrismaMock();
    prisma.user.findUnique.mockResolvedValue({ id: 8 });
    const service = new UsersService(
      prisma as unknown as PrismaService,
      new UserExcelParserService(),
    );

    await expect(
      service.create({
        name: 'Another Admin',
        email: ' ADMIN@KKU.AC.TH ',
        password: 'password123',
        role: UserRole.EVALUATOR,
      }),
    ).rejects.toMatchObject({ errorCode: 'EMAIL_ALREADY_EXISTS' });
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { email: 'admin@kku.ac.th' },
      select: { id: true },
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('does not allow a user to deactivate their own account', async () => {
    const { prisma } = createPrismaMock();
    prisma.user.findUnique.mockResolvedValue(activeAdmin);
    const service = new UsersService(
      prisma as unknown as PrismaService,
      new UserExcelParserService(),
    );

    await expect(
      service.update(1, { isActive: false }, 1),
    ).rejects.toMatchObject({ errorCode: 'CANNOT_DEACTIVATE_SELF' });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('preserves at least one active administrator', async () => {
    const { prisma } = createPrismaMock();
    prisma.user.findUnique.mockResolvedValue(activeAdmin);
    prisma.user.count.mockResolvedValue(0);
    const service = new UsersService(
      prisma as unknown as PrismaService,
      new UserExcelParserService(),
    );

    await expect(
      service.update(1, { isActive: false }, 2),
    ).rejects.toMatchObject({ errorCode: 'LAST_ACTIVE_ADMIN_REQUIRED' });
    expect(prisma.user.count).toHaveBeenCalledWith({
      where: {
        role: UserRole.ADMIN,
        isActive: true,
        id: { not: 1 },
      },
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
