import { PrismaService } from '../prisma/prisma.service';
import { ScholarshipTypesService } from './scholarship-types.service';

function createPrismaMock() {
  const tx = {
    scholarshipRound: { updateMany: jest.fn() },
    scholarshipType: { delete: jest.fn() },
  };
  const prisma = {
    $transaction: jest.fn((callback: (transaction: typeof tx) => unknown) =>
      callback(tx),
    ),
    scholarshipType: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
    },
  };
  return { prisma, tx };
}

describe('ScholarshipTypesService', () => {
  it('rejects duplicate names case-insensitively before creating a type', async () => {
    const { prisma } = createPrismaMock();
    prisma.scholarshipType.findFirst.mockResolvedValue({ id: 3 });
    const service = new ScholarshipTypesService(
      prisma as unknown as PrismaService,
    );

    await expect(
      service.create({ name: '  Merit Award  ' }),
    ).rejects.toMatchObject({
      errorCode: 'SCHOLARSHIP_TYPE_NAME_EXISTS',
    });
    expect(prisma.scholarshipType.findFirst).toHaveBeenCalledWith({
      where: { name: { equals: 'Merit Award', mode: 'insensitive' } },
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('does not delete a type linked to an open or closed round', async () => {
    const { prisma } = createPrismaMock();
    prisma.scholarshipType.findUnique.mockResolvedValue({
      id: 3,
      rounds: [{ id: 8, name: 'Current round', status: 'OPEN' }],
    });
    const service = new ScholarshipTypesService(
      prisma as unknown as PrismaService,
    );

    await expect(service.delete(3)).rejects.toMatchObject({
      errorCode: 'CANNOT_DELETE_ACTIVE_SCHOLARSHIP_TYPE',
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
