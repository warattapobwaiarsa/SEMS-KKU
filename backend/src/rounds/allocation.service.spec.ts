import { AllocationStatus } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RoundsService } from './rounds.service';

function createPrismaMock() {
  const tx = {
    allocation: { upsert: jest.fn() },
    auditLog: { create: jest.fn() },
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

describe('RoundsService allocation rules', () => {
  const submittedEvaluation = {
    status: 'SUBMITTED',
    totalScore: 80,
  };

  it('rejects changes to finalized allocations', async () => {
    const { prisma } = createPrismaMock();
    prisma.scholarshipRound.findUnique.mockResolvedValue({
      allocation: { status: AllocationStatus.FINALIZED },
      amountOptions: [],
    });
    const service = new RoundsService(prisma as unknown as PrismaService);

    await expect(
      service.saveAllocations(1, {
        allocations: [{ applicantId: 10, isAwarded: true, amount: 1000 }],
      }),
    ).rejects.toMatchObject({ errorCode: 'ALLOCATION_FINALIZED' });
  });

  it('rejects awarded amounts not in the round dropdown options', async () => {
    const { prisma } = createPrismaMock();
    prisma.scholarshipRound.findUnique.mockResolvedValue({
      allocation: {
        id: 2,
        status: AllocationStatus.EDITING,
        totalBudget: 5000,
        maxRecipients: 2,
      },
      amountOptions: [{ amount: 2000 }],
    });
    const service = new RoundsService(prisma as unknown as PrismaService);

    await expect(
      service.saveAllocations(1, {
        allocations: [{ applicantId: 10, isAwarded: true, amount: 1000 }],
      }),
    ).rejects.toMatchObject({
      errorCode: 'INVALID_ALLOCATION_AMOUNT',
    });
  });

  it('rejects allocation that exceeds the round budget', async () => {
    const { prisma } = createPrismaMock();
    prisma.scholarshipRound.findUnique.mockResolvedValue({
      allocation: {
        id: 2,
        status: AllocationStatus.EDITING,
        totalBudget: 5000,
        maxRecipients: 2,
      },
      amountOptions: [],
    });
    prisma.applicant.findMany.mockResolvedValue([
      { id: 10, evaluations: [submittedEvaluation] },
    ]);
    prisma.allocation.findMany.mockResolvedValue([]);
    const service = new RoundsService(prisma as unknown as PrismaService);

    await expect(
      service.saveAllocations(1, {
        allocations: [{ applicantId: 10, isAwarded: true, amount: 6000 }],
      }),
    ).rejects.toMatchObject({ errorCode: 'BUDGET_EXCEEDED' });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects allocation that exceeds the round quota', async () => {
    const { prisma } = createPrismaMock();
    prisma.scholarshipRound.findUnique.mockResolvedValue({
      allocation: {
        id: 2,
        status: AllocationStatus.EDITING,
        totalBudget: 10000,
        maxRecipients: 1,
      },
      amountOptions: [],
    });
    prisma.applicant.findMany.mockResolvedValue([
      { id: 10, evaluations: [submittedEvaluation] },
      { id: 11, evaluations: [submittedEvaluation] },
    ]);
    prisma.allocation.findMany.mockResolvedValue([]);
    const service = new RoundsService(prisma as unknown as PrismaService);

    await expect(
      service.saveAllocations(1, {
        allocations: [
          { applicantId: 10, isAwarded: true, amount: 1000 },
          { applicantId: 11, isAwarded: true, amount: 1000 },
        ],
      }),
    ).rejects.toMatchObject({ errorCode: 'MAX_RECIPIENTS_EXCEEDED' });
  });

  it('rejects setting budget below existing awarded amounts', async () => {
    const { prisma } = createPrismaMock();
    prisma.scholarshipRound.findUnique.mockResolvedValue({
      allocation: {
        status: AllocationStatus.EDITING,
        totalBudget: 10000,
        maxRecipients: 2,
        allocations: [{ isAwarded: true, amount: 5000 }],
      },
      amountOptions: [],
    });
    const service = new RoundsService(prisma as unknown as PrismaService);

    await expect(
      service.updateRoundQuota(1, { totalBudget: 4000 }),
    ).rejects.toMatchObject({ errorCode: 'BUDGET_BELOW_ALLOCATED' });
  });

  it('rejects changing the budget after any amount has been allocated', async () => {
    const { prisma } = createPrismaMock();
    prisma.scholarshipRound.findUnique.mockResolvedValue({
      allocation: {
        status: AllocationStatus.EDITING,
        totalBudget: 10000,
        maxRecipients: 2,
        allocations: [{ isAwarded: true, amount: 1000 }],
      },
      amountOptions: [],
    });
    const service = new RoundsService(prisma as unknown as PrismaService);

    await expect(
      service.updateRoundQuota(1, { totalBudget: 12000 }),
    ).rejects.toMatchObject({ errorCode: 'BUDGET_ALREADY_ALLOCATED' });
  });

  it('rejects a zero budget', async () => {
    const { prisma } = createPrismaMock();
    const service = new RoundsService(prisma as unknown as PrismaService);

    await expect(
      service.updateRoundQuota(1, { totalBudget: 0 }),
    ).rejects.toMatchObject({ errorCode: 'INVALID_BUDGET' });
    expect(prisma.scholarshipRound.findUnique).not.toHaveBeenCalled();
  });

  it('does not allow allocation before a positive budget is set', async () => {
    const { prisma } = createPrismaMock();
    prisma.scholarshipRound.findUnique.mockResolvedValue({
      allocation: {
        id: 2,
        status: AllocationStatus.EDITING,
        totalBudget: 0,
        maxRecipients: 2,
      },
      amountOptions: [],
    });
    const service = new RoundsService(prisma as unknown as PrismaService);

    await expect(
      service.saveAllocations(1, {
        allocations: [{ applicantId: 10, isAwarded: true, amount: 1000 }],
      }),
    ).rejects.toMatchObject({ errorCode: 'INVALID_BUDGET' });
    expect(prisma.allocationSummary.create).not.toHaveBeenCalled();
  });

  it('does not award an applicant without submitted evaluations', async () => {
    const { prisma } = createPrismaMock();
    prisma.scholarshipRound.findUnique.mockResolvedValue({
      allocation: {
        id: 2,
        status: AllocationStatus.EDITING,
        totalBudget: 5000,
        maxRecipients: 2,
      },
      amountOptions: [],
    });
    prisma.applicant.findMany.mockResolvedValue([{ id: 10, evaluations: [] }]);
    prisma.allocation.findMany.mockResolvedValue([]);
    const service = new RoundsService(prisma as unknown as PrismaService);

    await expect(
      service.saveAllocations(1, {
        allocations: [{ applicantId: 10, isAwarded: true, amount: 1000 }],
      }),
    ).rejects.toMatchObject({
      errorCode: 'APPLICANT_NOT_ELIGIBLE_FOR_ALLOCATION',
    });
  });

  it('uses student code rather than GPA to break allocation ranking ties', async () => {
    const { prisma } = createPrismaMock();
    prisma.scholarshipRound.findUnique.mockResolvedValue({
      id: 1,
      name: 'Test scholarship',
      status: 'CLOSED',
      applicants: [
        {
          id: 10,
          studentCode: '66000001',
          titlePrefix: 'นาย',
          firstName: 'First',
          lastName: 'Student',
          faculty: 'Engineering',
          major: 'Computer',
          studyYear: 1,
          gpa: 2,
          contact: null,
          evaluations: [submittedEvaluation],
        },
        {
          id: 11,
          studentCode: '66000002',
          titlePrefix: 'นาย',
          firstName: 'Second',
          lastName: 'Student',
          faculty: 'Engineering',
          major: 'Computer',
          studyYear: 1,
          gpa: 4,
          contact: null,
          evaluations: [submittedEvaluation],
        },
      ],
      allocation: {
        id: 2,
        totalBudget: 10000,
        maxRecipients: 2,
        status: AllocationStatus.EDITING,
        statusChangedAt: null,
        allocations: [],
      },
      amountOptions: [],
    });
    const service = new RoundsService(prisma as unknown as PrismaService);

    const result = await service.getAllocationSummary(1);

    expect(result.data.allocations.map((item) => item.studentCode)).toEqual([
      '66000001',
      '66000002',
    ]);
  });
});
