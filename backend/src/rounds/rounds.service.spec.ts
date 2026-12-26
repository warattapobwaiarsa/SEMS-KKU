import {
  AllocationStatus,
  RoundStatus,
  SubCriteriaType,
} from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RoundsService } from './rounds.service';

function createPrismaMock() {
  const tx = {
    $queryRaw: jest.fn(),
    scholarshipRound: {
      findUnique: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
    },
    scholarshipType: { findUnique: jest.fn() },
    user: { findMany: jest.fn() },
    auditLog: { create: jest.fn() },
    allocation: { upsert: jest.fn() },
  };
  const prisma = {
    $transaction: jest.fn((callback: (transaction: typeof tx) => unknown) =>
      callback(tx),
    ),
    scholarshipRound: { findUnique: jest.fn() },
    applicant: { findMany: jest.fn() },
    allocation: { findMany: jest.fn() },
    allocationSummary: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      upsert: jest.fn(),
    },
    auditLog: { create: jest.fn() },
  };
  return { prisma, tx };
}

function readyRound(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    name: 'Test scholarship',
    academicYear: 2569,
    semester: 1,
    status: RoundStatus.DRAFT,
    criteria: {
      name: 'Criteria',
      targetScore: 100,
      subCriteria: [{ type: SubCriteriaType.SCORED, maxScore: 100 }],
    },
    _count: { applicants: 1 },
    importBatches: [],
    evaluators: [{ evaluator: { id: 1, isActive: true } }],
    ...overrides,
  };
}

describe('RoundsService business rules', () => {
  it('reports readiness blockers from actual round data', async () => {
    const { prisma } = createPrismaMock();
    prisma.scholarshipRound.findUnique.mockResolvedValue(
      readyRound({
        _count: { applicants: 0 },
        evaluators: [{ evaluator: { id: 1, isActive: false } }],
      }),
    );
    const service = new RoundsService(prisma as unknown as PrismaService);

    const result = await service.checkOpenReadiness(1);

    expect(result.isReady).toBe(false);
    expect(result.reasons).toEqual(
      expect.arrayContaining([
        'ต้องมีข้อมูลผู้สมัครอย่างน้อย 1 คนในรอบทุน',
        'กรุณากำหนดผู้ประเมินประจำรอบทุนที่เปิดใช้งานอยู่อย่างน้อย 1 คน',
      ]),
    );
  });

  it('allows opening readiness with applicants, scored criteria and active evaluator', async () => {
    const { prisma } = createPrismaMock();
    prisma.scholarshipRound.findUnique.mockResolvedValue(readyRound());
    const service = new RoundsService(prisma as unknown as PrismaService);

    await expect(service.checkOpenReadiness(1)).resolves.toMatchObject({
      isReady: true,
      applicantCount: 1,
    });
  });

  it('blocks opening readiness when criterion maximums do not equal the target', async () => {
    const { prisma } = createPrismaMock();
    prisma.scholarshipRound.findUnique.mockResolvedValue(
      readyRound({
        criteria: {
          name: 'Criteria',
          targetScore: 100,
          subCriteria: [{ type: SubCriteriaType.SCORED, maxScore: 80 }],
        },
      }),
    );
    const service = new RoundsService(prisma as unknown as PrismaService);

    const result = await service.checkOpenReadiness(1);

    expect(result.isReady).toBe(false);
    expect(result.reasons).toContain(
      'ผลรวมคะแนนสูงสุดของเกณฑ์ย่อยแบบมีคะแนนต้องเท่ากับคะแนนรวมเป้าหมาย (100)',
    );
  });

  it('does not create a round using an inactive scholarship type', async () => {
    const { prisma, tx } = createPrismaMock();
    tx.user.findMany.mockResolvedValue([{ id: 1 }]);
    tx.scholarshipType.findUnique.mockResolvedValue({
      id: 2,
      isActive: false,
      defaultCriteriaId: null,
    });
    const service = new RoundsService(prisma as unknown as PrismaService);

    await expect(
      service.create({
        name: 'Test scholarship',
        academicYear: 2569,
        semester: 1,
        scholarshipTypeId: 2,
        totalBudget: 0,
        maxRecipients: 1,
        amountOptions: [{ amount: 1000 }],
        evaluatorIds: [1],
      }),
    ).rejects.toMatchObject({ errorCode: 'SCHOLARSHIP_TYPE_INACTIVE' });
    expect(tx.scholarshipRound.create).not.toHaveBeenCalled();
  });

  it('requires acknowledgement when applicants have no submitted evaluation', async () => {
    const { prisma, tx } = createPrismaMock();
    tx.scholarshipRound.findUnique.mockResolvedValue({
      status: RoundStatus.OPEN,
      applicants: [
        {
          id: 10,
          studentCode: '66000001',
          titlePrefix: 'นาย',
          firstName: 'Test',
          lastName: 'Student',
          evaluations: [],
        },
      ],
    });
    const service = new RoundsService(prisma as unknown as PrismaService);

    await expect(service.closeRound(1, {})).rejects.toMatchObject({
      errorCode: 'ROUND_CLOSE_ACK_REQUIRED',
    });
    expect(tx.scholarshipRound.update).not.toHaveBeenCalled();
  });

  it('rejects stale acknowledgement counts when closing a round', async () => {
    const { prisma, tx } = createPrismaMock();
    tx.scholarshipRound.findUnique.mockResolvedValue({
      status: RoundStatus.OPEN,
      applicants: [
        {
          id: 10,
          studentCode: '66000001',
          titlePrefix: 'นาย',
          firstName: 'Test',
          lastName: 'Student',
          evaluations: [],
        },
      ],
    });
    const service = new RoundsService(prisma as unknown as PrismaService);

    await expect(
      service.closeRound(1, { acknowledged: true, acknowledgedCount: 0 }),
    ).rejects.toMatchObject({ errorCode: 'ROUND_CLOSE_STATE_CHANGED' });
    expect(tx.scholarshipRound.update).not.toHaveBeenCalled();
  });

  it('requires a non-empty reopen reason no longer than 500 characters', async () => {
    const { prisma } = createPrismaMock();
    const service = new RoundsService(prisma as unknown as PrismaService);

    await expect(
      service.reopenRound(1, { reason: '   ' }),
    ).rejects.toMatchObject({ errorCode: 'ROUND_REOPEN_REASON_REQUIRED' });
    await expect(
      service.reopenRound(1, { reason: 'x'.repeat(501) }),
    ).rejects.toMatchObject({ errorCode: 'ROUND_REOPEN_REASON_TOO_LONG' });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('does not reopen a finalized round', async () => {
    const { prisma, tx } = createPrismaMock();
    tx.scholarshipRound.findUnique.mockResolvedValue(
      readyRound({
        status: RoundStatus.CLOSED,
        allocation: { status: AllocationStatus.FINALIZED },
      }),
    );
    const service = new RoundsService(prisma as unknown as PrismaService);

    await expect(
      service.reopenRound(1, { reason: 'Additional evaluation required' }),
    ).rejects.toMatchObject({ errorCode: 'ALLOCATION_FINALIZED' });
    expect(tx.scholarshipRound.update).not.toHaveBeenCalled();
  });
});
