/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-call */

import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { RoundsService } from './rounds.service';
import { PrismaService } from '../prisma/prisma.service';
import { BusinessException } from '../common/http-exception.filter';
import { AllocationStatus, RoundStatus, SubCriteriaType } from '@prisma/client';

describe('RoundsService', () => {
  let service: RoundsService;

  const mockPrismaService = {
    scholarshipRound: {
      count: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      groupBy: jest.fn().mockResolvedValue([]),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    applicant: {
      findMany: jest.fn().mockResolvedValue([]),
      deleteMany: jest.fn(),
    },
    applicantContact: {
      deleteMany: jest.fn(),
    },
    applicantSupportingInfo: {
      deleteMany: jest.fn(),
    },
    evaluation: {
      deleteMany: jest.fn(),
    },
    roundEvaluator: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
      findUnique: jest.fn(),
    },
    evaluationItem: {
      deleteMany: jest.fn(),
    },
    importBatch: {
      deleteMany: jest.fn(),
    },
    criteria: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
    scholarshipType: {
      findUnique: jest.fn(),
      count: jest.fn(),
    },
    subCriteria: {
      update: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
    allocationSummary: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      upsert: jest.fn(),
      deleteMany: jest.fn(),
    },
    allocation: {
      findMany: jest.fn().mockResolvedValue([]),
      upsert: jest.fn(),
      deleteMany: jest.fn(),
    },
    allocationAmountOption: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
    $queryRaw: jest.fn(),
    $transaction: jest.fn((cb: (tx: unknown) => unknown) =>
      cb(mockPrismaService),
    ),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoundsService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
      ],
    }).compile();

    service = module.get<RoundsService>(RoundsService);
    jest.clearAllMocks();
    // ค่าเริ่มต้นสำหรับการนับ usage ใน findOne / updateCriteriaOptions
    mockPrismaService.scholarshipRound.count.mockResolvedValue(0);
    mockPrismaService.scholarshipType.count.mockResolvedValue(0);
  });

  describe('findAll', () => {
    it('should return paginated rounds with criteria and applicant count', async () => {
      mockPrismaService.scholarshipRound.count.mockResolvedValueOnce(2);
      mockPrismaService.scholarshipRound.findMany.mockResolvedValueOnce([
        {
          id: 1,
          name: 'ทุนทั่วไป 2569/1',
          academicYear: 2569,
          semester: 1,
          status: RoundStatus.DRAFT,
          criteriaId: 10,
          criteria: { name: 'เกณฑ์ทุนทั่วไป' },
          _count: { applicants: 5 },
          createdAt: new Date(),
          openedAt: null,
          closedAt: null,
          updatedAt: new Date(),
        },
        {
          id: 2,
          name: 'ทุนเรียนดี 2569/1',
          academicYear: 2569,
          semester: 1,
          status: RoundStatus.OPEN,
          criteriaId: null,
          criteria: null,
          _count: { applicants: 12 },
          createdAt: new Date(),
          openedAt: new Date(),
          closedAt: null,
          updatedAt: new Date(),
        },
      ]);

      const result = await service.findAll({
        page: 1,
        limit: 10,
        search: 'ทุน',
      });

      expect(result.data.length).toBe(2);
      expect(result.data[0].criteriaName).toBe('เกณฑ์ทุนทั่วไป');
      expect(result.data[0].applicantCount).toBe(5);
      expect(result.meta.total).toBe(2);
    });

    it('should filter only OPEN rounds for EVALUATOR role (BR-EVL-01)', async () => {
      mockPrismaService.scholarshipRound.count.mockResolvedValueOnce(1);
      mockPrismaService.scholarshipRound.findMany.mockResolvedValueOnce([
        {
          id: 2,
          name: 'ทุนเรียนดี 2569/1',
          academicYear: 2569,
          semester: 1,
          status: RoundStatus.OPEN,
          criteriaId: null,
          criteria: null,
          _count: { applicants: 12 },
          createdAt: new Date(),
          openedAt: new Date(),
          closedAt: null,
          updatedAt: new Date(),
        },
      ]);

      const result = await service.findAll({ userRole: 'EVALUATOR' });

      expect(mockPrismaService.scholarshipRound.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ status: RoundStatus.OPEN }),
        }),
      );
      expect(result.data.length).toBe(1);
    });
  });

  describe('findOne', () => {
    it('should return round details with criteria, applicantCount and invalid rows count', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        name: 'ทุนวิจัย',
        academicYear: 2569,
        semester: 1,
        status: RoundStatus.DRAFT,
        criteriaId: 5,
        criteria: {
          id: 5,
          name: 'เกณฑ์วิจัย',
          subCriteria: [{ id: 1, title: 'ข้อเสนอ', sortOrder: 1 }],
        },
        _count: { applicants: 3 },
        importBatches: [{ invalidRows: 2, importedAt: new Date() }],
        createdAt: new Date(),
        openedAt: null,
        closedAt: null,
        updatedAt: new Date(),
      });

      const result = await service.findOne(1);

      expect(result.id).toBe(1);
      expect(result.applicantCount).toBe(3);
      expect(result.lastInvalidRowsCount).toBe(2);
      expect(result.criteria?.name).toBe('เกณฑ์วิจัย');
    });

    it('should throw NotFoundException if round does not exist', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce(null);

      await expect(service.findOne(999)).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFoundException if EVALUATOR accesses non-OPEN round', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        status: RoundStatus.DRAFT,
        importBatches: [],
        _count: { applicants: 0 },
      });

      await expect(service.findOne(1, 'EVALUATOR')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('create', () => {
    const defaultAmountOptions = [{ amount: 5000 }, { amount: 10000 }];
    const defaultTotalBudget = 100000;
    const defaultMaxRecipients = 5;

    it('should throw ACADEMIC_YEAR_OUT_OF_RANGE if year is not 2550-2700 (BR-RND-01)', async () => {
      const dto = {
        name: 'ทุนทั่วไป',
        academicYear: 2549,
        semester: 1,
        amountOptions: defaultAmountOptions,
        totalBudget: defaultTotalBudget,
        maxRecipients: defaultMaxRecipients,
      };

      try {
        await service.create(dto);
      } catch (err: unknown) {
        const error = err as BusinessException;
        expect(error.errorCode).toBe('ACADEMIC_YEAR_OUT_OF_RANGE');
      }
    });

    it('should throw SEMESTER_OUT_OF_RANGE if semester is not 1 or 2 (BR-RND-02)', async () => {
      const dto = {
        name: 'ทุนทั่วไป',
        academicYear: 2569,
        semester: 3,
        amountOptions: defaultAmountOptions,
        totalBudget: defaultTotalBudget,
        maxRecipients: defaultMaxRecipients,
      };

      try {
        await service.create(dto);
      } catch (err: unknown) {
        const error = err as BusinessException;
        expect(error.errorCode).toBe('SEMESTER_OUT_OF_RANGE');
      }
    });

    it('should throw AMOUNT_OPTIONS_REQUIRED if amountOptions is empty', async () => {
      await expect(
        service.create({
          name: 'ทุนทั่วไป 2569/1',
          academicYear: 2569,
          semester: 1,
          amountOptions: [],
          totalBudget: defaultTotalBudget,
          maxRecipients: defaultMaxRecipients,
        }),
      ).rejects.toThrow(BusinessException);
    });

    it('should throw DUPLICATE_AMOUNT_OPTION if amountOptions contains duplicates', async () => {
      await expect(
        service.create({
          name: 'ทุนทั่วไป 2569/1',
          academicYear: 2569,
          semester: 1,
          amountOptions: [{ amount: 5000 }, { amount: 5000 }],
          totalBudget: defaultTotalBudget,
          maxRecipients: defaultMaxRecipients,
        }),
      ).rejects.toThrow(BusinessException);
    });

    it('should throw EVALUATOR_REQUIRED if evaluatorIds is empty', async () => {
      await expect(
        service.create({
          name: 'ทุนทั่วไป 2569/1',
          academicYear: 2569,
          semester: 1,
          amountOptions: defaultAmountOptions,
          totalBudget: defaultTotalBudget,
          maxRecipients: defaultMaxRecipients,
          evaluatorIds: [],
        }),
      ).rejects.toMatchObject({ errorCode: 'EVALUATOR_REQUIRED' });
    });

    it('should create round in DRAFT status', async () => {
      mockPrismaService.user.findMany.mockResolvedValueOnce([{ id: 2 }]);
      mockPrismaService.scholarshipRound.create.mockResolvedValueOnce({
        id: 1,
        name: 'ทุนทั่วไป 2569/1',
        academicYear: 2569,
        semester: 1,
        status: RoundStatus.DRAFT,
        criteriaId: null,
        criteria: null,
        amountOptions: [
          { id: 1, amount: 5000, sortOrder: 1 },
          { id: 2, amount: 10000, sortOrder: 2 },
        ],
        allocation: {
          totalBudget: defaultTotalBudget,
          maxRecipients: defaultMaxRecipients,
        },
        createdAt: new Date(),
        openedAt: null,
        closedAt: null,
        updatedAt: new Date(),
      });

      const result = await service.create({
        name: 'ทุนทั่วไป 2569/1',
        academicYear: 2569,
        semester: 1,
        amountOptions: defaultAmountOptions,
        totalBudget: defaultTotalBudget,
        maxRecipients: defaultMaxRecipients,
        evaluatorIds: [2],
      });

      expect(result.id).toBe(1);
      expect(result.status).toBe(RoundStatus.DRAFT);
      expect(result.applicantCount).toBe(0);
      expect(result.amountOptions).toHaveLength(2);
      expect(result.totalBudget).toBe(defaultTotalBudget);
      expect(result.maxRecipients).toBe(defaultMaxRecipients);
    });

    it('should throw SCHOLARSHIP_TYPE_INACTIVE when creating round with inactive type', async () => {
      mockPrismaService.user.findMany.mockResolvedValueOnce([{ id: 2 }]);
      mockPrismaService.scholarshipType.findUnique.mockResolvedValueOnce({
        id: 2,
        name: 'ทุนปิด',
        isActive: false,
      });

      try {
        await service.create({
          name: 'ทุนปิด 2569/1',
          academicYear: 2569,
          semester: 1,
          scholarshipTypeId: 2,
          amountOptions: defaultAmountOptions,
          totalBudget: defaultTotalBudget,
          maxRecipients: defaultMaxRecipients,
          evaluatorIds: [2],
        });
        fail('Should throw');
      } catch (err: unknown) {
        const error = err as BusinessException;
        expect(error.errorCode).toBe('SCHOLARSHIP_TYPE_INACTIVE');
      }
    });

    it('should auto-assign defaultCriteriaId from scholarshipType when criteriaId not provided', async () => {
      mockPrismaService.user.findMany.mockResolvedValueOnce([{ id: 2 }]);
      mockPrismaService.scholarshipType.findUnique.mockResolvedValueOnce({
        id: 1,
        name: 'ทุนขาดแคลน',
        isActive: true,
        defaultCriteriaId: 10,
      });
      mockPrismaService.scholarshipRound.create.mockResolvedValueOnce({
        id: 2,
        name: 'ทุนขาดแคลน 2569/1',
        academicYear: 2569,
        semester: 1,
        status: RoundStatus.DRAFT,
        scholarshipTypeId: 1,
        criteriaId: 10,
        criteria: { id: 10, name: 'เกณฑ์ขาดแคลน' },
        scholarshipType: { id: 1, name: 'ทุนขาดแคลน' },
        amountOptions: [],
        createdAt: new Date(),
        openedAt: null,
        closedAt: null,
        updatedAt: new Date(),
      });

      const result = await service.create({
        name: 'ทุนขาดแคลน 2569/1',
        academicYear: 2569,
        semester: 1,
        scholarshipTypeId: 1,
        amountOptions: defaultAmountOptions,
        totalBudget: defaultTotalBudget,
        maxRecipients: defaultMaxRecipients,
        evaluatorIds: [2],
      });

      expect(mockPrismaService.scholarshipRound.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            criteriaId: 10,
            scholarshipTypeId: 1,
          }),
        }),
      );
      expect(result.criteriaId).toBe(10);
    });

    it('should carry score options when creating a round-specific criteria', async () => {
      mockPrismaService.user.findMany.mockResolvedValueOnce([{ id: 2 }]);
      mockPrismaService.criteria.findUnique.mockResolvedValueOnce(null);
      mockPrismaService.criteria.create.mockResolvedValueOnce({
        id: 77,
        name: 'เกณฑ์เฉพาะรอบ',
        targetScore: 100,
      });
      mockPrismaService.scholarshipRound.create.mockResolvedValueOnce({
        id: 5,
        name: 'ทุนทั่วไป 2569/1',
        academicYear: 2569,
        semester: 1,
        status: RoundStatus.DRAFT,
        scholarshipTypeId: null,
        criteriaId: 77,
        criteria: { id: 77, name: 'เกณฑ์เฉพาะรอบ' },
        scholarshipType: null,
        amountOptions: [],
        createdAt: new Date(),
        openedAt: null,
        closedAt: null,
        updatedAt: new Date(),
      });

      await service.create({
        name: 'ทุนทั่วไป 2569/1',
        academicYear: 2569,
        semester: 1,
        amountOptions: defaultAmountOptions,
        totalBudget: defaultTotalBudget,
        maxRecipients: defaultMaxRecipients,
        evaluatorIds: [2],
        criteria: {
          name: 'เกณฑ์เฉพาะรอบ',
          targetScore: 100,
          subCriteria: [
            {
              sortOrder: 1,
              title: 'จิตอาสา',
              type: SubCriteriaType.SCORED,
              maxScore: 100,
              options: [{ label: 'ดีมาก', score: 100 }],
            },
          ],
        },
      });

      const criteriaCreateArgs =
        mockPrismaService.criteria.create.mock.calls[0][0];
      expect(
        criteriaCreateArgs.data.subCriteria.create[0].options.create,
      ).toEqual([{ label: 'ดีมาก', score: 100, sortOrder: 1 }]);
    });
  });

  describe('update', () => {
    it('should throw NotFoundException if round does not exist', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce(null);

      await expect(
        service.update(999, { name: 'ไม่มีอยู่จริง' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw INVALID_ROUND_STATUS if round is not DRAFT', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        status: RoundStatus.CLOSED,
      });

      try {
        await service.update(1, { name: 'เปลี่ยนชื่อ' });
      } catch (err: unknown) {
        const error = err as BusinessException;
        expect(error.errorCode).toBe('INVALID_ROUND_STATUS');
      }
    });

    it('should throw ACADEMIC_YEAR_OUT_OF_RANGE on update if year is invalid', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        status: RoundStatus.DRAFT,
      });

      try {
        await service.update(1, { academicYear: 2026 });
      } catch (err: unknown) {
        const error = err as BusinessException;
        expect(error.errorCode).toBe('ACADEMIC_YEAR_OUT_OF_RANGE');
      }
    });

    it('should throw SEMESTER_OUT_OF_RANGE on update if semester is invalid', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        status: RoundStatus.DRAFT,
      });

      try {
        await service.update(1, { semester: 0 });
      } catch (err: unknown) {
        const error = err as BusinessException;
        expect(error.errorCode).toBe('SEMESTER_OUT_OF_RANGE');
      }
    });

    it('should successfully update round when in DRAFT status', async () => {
      mockPrismaService.scholarshipRound.findUnique
        .mockResolvedValueOnce({ id: 1, status: RoundStatus.DRAFT })
        // findOne(1) call
        .mockResolvedValueOnce({
          id: 1,
          name: 'ชื่อใหม่ 2569',
          academicYear: 2569,
          semester: 2,
          status: RoundStatus.DRAFT,
          criteriaId: null,
          criteria: null,
          _count: { applicants: 0 },
          importBatches: [],
          createdAt: new Date(),
          openedAt: null,
          closedAt: null,
          updatedAt: new Date(),
        });
      mockPrismaService.scholarshipRound.update.mockResolvedValueOnce({
        id: 1,
      });

      const result = await service.update(1, {
        name: 'ชื่อใหม่ 2569',
        semester: 2,
      });

      expect(mockPrismaService.scholarshipRound.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { name: 'ชื่อใหม่ 2569', semester: 2 },
      });
      expect(result.name).toBe('ชื่อใหม่ 2569');
      expect(result.semester).toBe(2);
    });

    it('should throw CRITERIA_RESET_CONFIRMATION_REQUIRED if changing scholarship type with default criteria without confirm', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        status: RoundStatus.DRAFT,
        scholarshipTypeId: 1,
        criteriaId: 10,
      });
      mockPrismaService.scholarshipType.findUnique.mockResolvedValueOnce({
        id: 2,
        name: 'ประเภทใหม่',
        isActive: true,
        defaultCriteriaId: 20, // Different criteria
      });

      try {
        await service.update(1, { scholarshipTypeId: 2 });
        fail('Should throw');
      } catch (err: unknown) {
        const error = err as BusinessException;
        expect(error.errorCode).toBe('CRITERIA_RESET_CONFIRMATION_REQUIRED');
      }
    });

    it('should update criteriaId to defaultCriteriaId when confirmCriteriaReset is true', async () => {
      mockPrismaService.scholarshipRound.findUnique
        .mockResolvedValueOnce({
          id: 1,
          status: RoundStatus.DRAFT,
          scholarshipTypeId: 1,
          criteriaId: 10,
        })
        .mockResolvedValueOnce({
          id: 1,
          name: 'รอบ 1',
          academicYear: 2569,
          semester: 1,
          status: RoundStatus.DRAFT,
          scholarshipTypeId: 2,
          criteriaId: 20,
          criteria: { name: 'เกณฑ์ใหม่' },
          scholarshipType: { name: 'ประเภทใหม่' },
          _count: { applicants: 0 },
          importBatches: [],
          createdAt: new Date(),
          openedAt: null,
          closedAt: null,
          updatedAt: new Date(),
        });
      mockPrismaService.scholarshipType.findUnique.mockResolvedValueOnce({
        id: 2,
        name: 'ประเภทใหม่',
        isActive: true,
        defaultCriteriaId: 20,
      });
      mockPrismaService.scholarshipRound.update.mockResolvedValueOnce({
        id: 1,
      });

      await service.update(1, {
        scholarshipTypeId: 2,
        confirmCriteriaReset: true,
      });

      expect(mockPrismaService.scholarshipRound.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            scholarshipTypeId: 2,
            criteriaId: 20,
          }),
        }),
      );
    });
  });

  describe('linkCriteria', () => {
    it('should throw NotFoundException if round does not exist', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce(null);

      await expect(
        service.linkCriteria(999, { criteriaId: 1 }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw INVALID_ROUND_STATUS if round is not DRAFT (BR-RND-07)', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        status: RoundStatus.OPEN,
      });

      try {
        await service.linkCriteria(1, { criteriaId: 5 });
      } catch (err: unknown) {
        const error = err as BusinessException;
        expect(error.errorCode).toBe('INVALID_ROUND_STATUS');
      }
    });

    it('should throw NotFoundException if target criteria does not exist', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        status: RoundStatus.DRAFT,
      });
      mockPrismaService.criteria.findUnique.mockResolvedValueOnce(null);

      await expect(
        service.linkCriteria(1, { criteriaId: 999 }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should link criteria to DRAFT round successfully', async () => {
      mockPrismaService.scholarshipRound.findUnique
        .mockResolvedValueOnce({ id: 1, status: RoundStatus.DRAFT })
        // findOne(1) call
        .mockResolvedValueOnce({
          id: 1,
          name: 'รอบทุน',
          academicYear: 2569,
          semester: 1,
          status: RoundStatus.DRAFT,
          criteriaId: 5,
          criteria: { id: 5, name: 'เกณฑ์ใหม่', subCriteria: [] },
          _count: { applicants: 0 },
          importBatches: [],
          createdAt: new Date(),
          openedAt: null,
          closedAt: null,
          updatedAt: new Date(),
        });
      mockPrismaService.criteria.findUnique.mockResolvedValueOnce({
        id: 5,
        name: 'เกณฑ์ใหม่',
      });
      mockPrismaService.scholarshipRound.update.mockResolvedValueOnce({
        id: 1,
      });

      const result = await service.linkCriteria(1, { criteriaId: 5 });

      expect(mockPrismaService.scholarshipRound.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { criteriaId: 5 },
      });
      expect(result.criteriaId).toBe(5);
    });
  });

  describe('updateCriteriaOptions (Feature 1 — ตัวเลือกคะแนนบนหน้าของรอบ)', () => {
    const criteriaBase = {
      id: 5,
      name: 'เกณฑ์กลาง',
      targetScore: 100,
      subCriteria: [
        {
          id: 10,
          sortOrder: 1,
          title: 'ผลการเรียน',
          type: SubCriteriaType.SCORED,
          maxScore: 10,
          allowComment: true,
          options: [{ id: 1, label: 'เดิม', score: 5, sortOrder: 1 }],
        },
        {
          id: 11,
          sortOrder: 2,
          title: 'หมายเหตุ',
          type: SubCriteriaType.TEXT,
          maxScore: null,
          allowComment: false,
          options: [],
        },
      ],
    };

    const draftRound = {
      id: 1,
      name: 'รอบ 1/2569',
      academicYear: 2569,
      semester: 1,
      status: RoundStatus.DRAFT,
      criteriaId: 5,
      criteria: criteriaBase,
    };

    const findOneShape = {
      id: 1,
      name: 'รอบ 1/2569',
      academicYear: 2569,
      semester: 1,
      status: RoundStatus.DRAFT,
      criteriaId: 5,
      scholarshipTypeId: null,
      scholarshipTypeName: null,
      scholarshipType: null,
      criteria: criteriaBase,
      _count: { applicants: 0 },
      importBatches: [],
      createdAt: new Date(),
      openedAt: null,
      closedAt: null,
      updatedAt: new Date(),
    };

    it('should reject non-DRAFT round with INVALID_ROUND_STATUS', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        ...draftRound,
        status: RoundStatus.OPEN,
      });

      await expect(
        service.updateCriteriaOptions(1, { subCriteria: [{ id: 10 }] }),
      ).rejects.toMatchObject({ errorCode: 'INVALID_ROUND_STATUS' });
      expect(mockPrismaService.scholarshipRound.update).not.toHaveBeenCalled();
    });

    it('should update options in place when criteria is used only by this round and is not a default', async () => {
      mockPrismaService.scholarshipRound.findUnique
        .mockResolvedValueOnce(draftRound)
        .mockResolvedValueOnce(findOneShape);
      mockPrismaService.scholarshipRound.count.mockResolvedValueOnce(1);
      mockPrismaService.scholarshipType.count.mockResolvedValueOnce(0);
      mockPrismaService.subCriteria.update.mockResolvedValue({});

      const result = await service.updateCriteriaOptions(1, {
        subCriteria: [{ id: 10, options: [{ label: 'ดีมาก', score: 9 }] }],
      });

      expect(mockPrismaService.subCriteria.update).toHaveBeenCalledWith({
        where: { id: 10 },
        data: {
          options: {
            deleteMany: {},
            create: [{ label: 'ดีมาก', score: 9, sortOrder: 1 }],
          },
        },
      });
      expect(mockPrismaService.criteria.create).not.toHaveBeenCalled();
      expect(mockPrismaService.scholarshipRound.update).not.toHaveBeenCalled();
      expect(mockPrismaService.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'CRITERIA_UPDATE',
            roundId: 1,
            detail: { mode: 'in_place', subCriteriaIds: [10] },
          }),
        }),
      );
      expect(result.criteriaId).toBe(5);
    });

    it('should clear options in place when an empty array is sent', async () => {
      mockPrismaService.scholarshipRound.findUnique
        .mockResolvedValueOnce(draftRound)
        .mockResolvedValueOnce(findOneShape);
      mockPrismaService.scholarshipRound.count.mockResolvedValueOnce(1);
      mockPrismaService.scholarshipType.count.mockResolvedValueOnce(0);

      await service.updateCriteriaOptions(1, {
        subCriteria: [{ id: 10, options: [] }],
      });

      expect(mockPrismaService.subCriteria.update).toHaveBeenCalledWith({
        where: { id: 10 },
        data: { options: { deleteMany: {} } },
      });
    });

    it('should clone criteria and copy preserved options when criteria is shared', async () => {
      mockPrismaService.scholarshipRound.findUnique
        .mockResolvedValueOnce(draftRound)
        .mockResolvedValueOnce(findOneShape);
      mockPrismaService.scholarshipRound.count.mockResolvedValueOnce(2);
      mockPrismaService.scholarshipType.count.mockResolvedValueOnce(0);
      mockPrismaService.criteria.findUnique.mockResolvedValueOnce(null);
      mockPrismaService.criteria.create.mockResolvedValueOnce({
        id: 99,
        name: 'เกณฑ์กลาง (เฉพาะรอบ รอบ 1/2569)',
      });
      mockPrismaService.scholarshipRound.update.mockResolvedValueOnce({
        id: 1,
      });

      await service.updateCriteriaOptions(1, {
        subCriteria: [{ id: 10, options: [{ label: 'ใหม่', score: 8 }] }],
      });

      const createArgs = mockPrismaService.criteria.create.mock.calls[0][0];
      expect(createArgs.data.name).toBe('เกณฑ์กลาง (เฉพาะรอบ รอบ 1/2569)');
      expect(createArgs.data.subCriteria.create[0]).toMatchObject({
        title: 'ผลการเรียน',
        type: SubCriteriaType.SCORED,
        maxScore: 10,
        options: {
          create: [{ label: 'ใหม่', score: 8, sortOrder: 1 }],
        },
      });
      expect(createArgs.data.subCriteria.create[1]).toMatchObject({
        title: 'หมายเหตุ',
        type: SubCriteriaType.TEXT,
        maxScore: null,
        allowComment: false,
      });
      expect(createArgs.data.subCriteria.create[1].options).toBeUndefined();
      expect(mockPrismaService.scholarshipRound.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { criteriaId: 99 },
      });
      expect(mockPrismaService.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'CRITERIA_CREATE',
            entityId: '99',
            detail: expect.objectContaining({ mode: 'cloned' }),
          }),
        }),
      );
    });

    it('should clone when criteria is the default of a scholarship type', async () => {
      mockPrismaService.scholarshipRound.findUnique
        .mockResolvedValueOnce(draftRound)
        .mockResolvedValueOnce(findOneShape);
      mockPrismaService.scholarshipRound.count.mockResolvedValueOnce(1);
      mockPrismaService.scholarshipType.count.mockResolvedValueOnce(1);
      mockPrismaService.criteria.findUnique.mockResolvedValueOnce(null);
      mockPrismaService.criteria.create.mockResolvedValueOnce({
        id: 99,
        name: 'เกณฑ์กลาง (เฉพาะรอบ รอบ 1/2569)',
      });
      mockPrismaService.scholarshipRound.update.mockResolvedValueOnce({
        id: 1,
      });

      await service.updateCriteriaOptions(1, {
        subCriteria: [{ id: 10, options: [{ label: 'ใหม่', score: 8 }] }],
      });

      expect(mockPrismaService.criteria.create).toHaveBeenCalled();
      expect(mockPrismaService.subCriteria.update).not.toHaveBeenCalled();
    });

    it('should add a numeric suffix when the clone name already exists', async () => {
      mockPrismaService.scholarshipRound.findUnique
        .mockResolvedValueOnce(draftRound)
        .mockResolvedValueOnce(findOneShape);
      mockPrismaService.scholarshipRound.count.mockResolvedValueOnce(2);
      mockPrismaService.criteria.findUnique
        .mockResolvedValueOnce({ id: 7 })
        .mockResolvedValueOnce(null);
      mockPrismaService.criteria.create.mockResolvedValueOnce({
        id: 99,
        name: 'เกณฑ์กลาง (เฉพาะรอบ รอบ 1/2569) (2)',
      });
      mockPrismaService.scholarshipRound.update.mockResolvedValueOnce({
        id: 1,
      });

      await service.updateCriteriaOptions(1, {
        subCriteria: [{ id: 10, options: [{ label: 'ใหม่', score: 8 }] }],
      });

      expect(mockPrismaService.criteria.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            name: 'เกณฑ์กลาง (เฉพาะรอบ รอบ 1/2569) (2)',
          }),
        }),
      );
    });

    it('should not re-link the round when cloning fails (no orphan/mislink)', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce(
        draftRound,
      );
      mockPrismaService.scholarshipRound.count.mockResolvedValueOnce(2);
      mockPrismaService.criteria.findUnique.mockResolvedValueOnce(null);
      mockPrismaService.criteria.create.mockRejectedValueOnce(
        new Error('create failed'),
      );

      await expect(
        service.updateCriteriaOptions(1, {
          subCriteria: [{ id: 10, options: [{ label: 'ใหม่', score: 8 }] }],
        }),
      ).rejects.toThrow('create failed');

      expect(mockPrismaService.scholarshipRound.update).not.toHaveBeenCalled();
    });

    it('should reuse the same options validation as criteria (SCORE_OUT_OF_RANGE)', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce(
        draftRound,
      );

      await expect(
        service.updateCriteriaOptions(1, {
          subCriteria: [{ id: 10, options: [{ label: 'เกิน', score: 99 }] }],
        }),
      ).rejects.toMatchObject({ errorCode: 'SCORE_OUT_OF_RANGE' });

      expect(mockPrismaService.subCriteria.update).not.toHaveBeenCalled();
      expect(mockPrismaService.criteria.create).not.toHaveBeenCalled();
      expect(mockPrismaService.auditLog.create).not.toHaveBeenCalled();
    });
  });

  describe('checkOpenReadiness', () => {
    it('should throw NotFoundException if round does not exist', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce(null);

      await expect(service.checkOpenReadiness(999)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should return isReady=false with reasons if preconditions fail', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        name: 'รอบทุน',
        academicYear: 2569,
        semester: 1,
        criteria: null, // No criteria
        _count: { applicants: 0 }, // 0 applicants
        importBatches: [{ invalidRows: 3 }],
      });

      const readiness = await service.checkOpenReadiness(1);

      expect(readiness.isReady).toBe(false);
      expect(readiness.reasons.length).toBeGreaterThanOrEqual(2);
      expect(readiness.lastInvalidRowsCount).toBe(3);
    });

    it('should return isReady=true when all 3 preconditions are met', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        name: 'รอบทุน 2569',
        academicYear: 2569,
        semester: 1,
        criteria: {
          name: 'เกณฑ์สมบูรณ์',
          subCriteria: [
            { type: SubCriteriaType.SCORED, maxScore: 60 },
            { type: SubCriteriaType.SCORED, maxScore: 40 },
          ],
        },
        _count: { applicants: 10 },
        importBatches: [],
        evaluators: [{ evaluator: { isActive: true } }],
      });

      const readiness = await service.checkOpenReadiness(1);

      expect(readiness.isReady).toBe(true);
      expect(readiness.reasons).toEqual([]);
      expect(readiness.applicantCount).toBe(10);
      expect(readiness.criteriaName).toBe('เกณฑ์สมบูรณ์');
    });

    it('should return isReady=false when no active evaluator is assigned', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        name: 'รอบทุน 2569',
        academicYear: 2569,
        semester: 1,
        criteria: {
          name: 'เกณฑ์สมบูรณ์',
          subCriteria: [{ type: SubCriteriaType.SCORED, maxScore: 100 }],
        },
        _count: { applicants: 10 },
        importBatches: [],
        evaluators: [],
      });

      const readiness = await service.checkOpenReadiness(1);

      expect(readiness.isReady).toBe(false);
      expect(readiness.reasons).toContain(
        'กรุณากำหนดผู้ประเมินประจำรอบทุนที่เปิดใช้งานอยู่อย่างน้อย 1 คน',
      );
    });
  });

  describe('openRound state transition', () => {
    it('should fail openRound if readiness pre-check fails (FR-RND-08)', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        name: 'ทุนทั่วไป',
        academicYear: 2569,
        semester: 1,
        status: RoundStatus.DRAFT,
        criteria: null,
        _count: { applicants: 0 },
        importBatches: [],
      });

      try {
        await service.openRound(1);
      } catch (err: unknown) {
        const error = err as BusinessException;
        expect(error.errorCode).toBe('ROUND_OPEN_PRECHECK_FAILED');
      }
    });

    it('should open round successfully, transition to OPEN, and log audit log', async () => {
      // 1. checkOpenReadiness call
      mockPrismaService.scholarshipRound.findUnique
        .mockResolvedValueOnce({
          id: 1,
          name: 'ทุนวิจัย 2569',
          academicYear: 2569,
          semester: 1,
          criteria: {
            name: 'เกณฑ์วิจัย',
            subCriteria: [{ type: SubCriteriaType.SCORED, maxScore: 100 }],
          },
          _count: { applicants: 5 },
          importBatches: [],
          evaluators: [{ evaluator: { isActive: true } }],
        })
        // 2. Inside transaction: lookup round
        .mockResolvedValueOnce({
          id: 1,
          status: RoundStatus.DRAFT,
        })
        // 3. findOne(1) return
        .mockResolvedValueOnce({
          id: 1,
          name: 'ทุนวิจัย 2569',
          academicYear: 2569,
          semester: 1,
          status: RoundStatus.OPEN,
          criteriaId: 1,
          criteria: null,
          _count: { applicants: 5 },
          importBatches: [],
          createdAt: new Date(),
          openedAt: new Date(),
          closedAt: null,
          updatedAt: new Date(),
        });

      mockPrismaService.scholarshipRound.update.mockResolvedValueOnce({
        id: 1,
      });
      mockPrismaService.auditLog.create.mockResolvedValueOnce({ id: 1 });

      const result = await service.openRound(1, 42);

      expect(mockPrismaService.scholarshipRound.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: RoundStatus.OPEN }),
        }),
      );
      expect(mockPrismaService.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ actorId: 42, roundId: 1 }),
        }),
      );
      expect(result.status).toBe(RoundStatus.OPEN);
    });
  });

  describe('checkCloseStatus', () => {
    it('should return unsubmitted applicants list and count', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        applicants: [
          {
            id: 101,
            studentCode: '653040001-1',
            titlePrefix: 'นาย',
            firstName: 'สมชาย',
            lastName: 'ใจดี',
            evaluations: [{ id: 1 }], // Submitted
          },
          {
            id: 102,
            studentCode: '653040002-2',
            titlePrefix: 'นางสาว',
            firstName: 'สมหญิง',
            lastName: 'สดใส',
            evaluations: [], // Unsubmitted
          },
        ],
      });

      const check = await service.checkCloseStatus(1);

      expect(check.roundId).toBe(1);
      expect(check.unsubmittedCount).toBe(1);
      expect(check.applicants[0].studentCode).toBe('653040002-2');
    });

    it('should throw NotFoundException if round does not exist', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce(null);

      await expect(service.checkCloseStatus(999)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('closeRound state transition', () => {
    it('should throw INVALID_ROUND_STATUS if round is not OPEN', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        status: RoundStatus.DRAFT,
        applicants: [],
      });

      try {
        await service.closeRound(1, {});
      } catch (err: unknown) {
        const error = err as BusinessException;
        expect(error.errorCode).toBe('INVALID_ROUND_STATUS');
      }
    });

    it('should throw ROUND_CLOSE_ACK_REQUIRED if unsubmitted applicants exist without acknowledge (FR-RND-12)', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        status: RoundStatus.OPEN,
        applicants: [
          {
            id: 10,
            studentCode: '653040001-1',
            titlePrefix: 'นาย',
            firstName: 'สมชาย',
            lastName: 'ใจดี',
            evaluations: [],
          },
        ],
      });

      try {
        await service.closeRound(1, {});
      } catch (err: unknown) {
        const error = err as BusinessException;
        expect(error.errorCode).toBe('ROUND_CLOSE_ACK_REQUIRED');
      }
    });

    it('should throw ROUND_CLOSE_STATE_CHANGED if acknowledged count differs from current unsubmitted count', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        status: RoundStatus.OPEN,
        applicants: [
          {
            id: 10,
            studentCode: '653040001-1',
            titlePrefix: 'นาย',
            firstName: 'สมชาย',
            lastName: 'ใจดี',
            evaluations: [], // Count is 1
          },
        ],
      });

      try {
        await service.closeRound(1, {
          acknowledged: true,
          acknowledgedCount: 2,
        });
      } catch (err: unknown) {
        const error = err as BusinessException;
        expect(error.errorCode).toBe('ROUND_CLOSE_STATE_CHANGED');
      }
    });

    it('should successfully close round and record AuditLog when unsubmitted count matches', async () => {
      mockPrismaService.scholarshipRound.findUnique
        .mockResolvedValueOnce({
          id: 1,
          status: RoundStatus.OPEN,
          applicants: [
            {
              id: 10,
              studentCode: '653040001-1',
              titlePrefix: 'นาย',
              firstName: 'สมชาย',
              lastName: 'ใจดี',
              evaluations: [],
            },
          ],
        })
        // findOne(1) return
        .mockResolvedValueOnce({
          id: 1,
          name: 'ทุนทั่วไป',
          academicYear: 2569,
          semester: 1,
          status: RoundStatus.CLOSED,
          criteriaId: null,
          criteria: null,
          _count: { applicants: 1 },
          importBatches: [],
          createdAt: new Date(),
          openedAt: new Date(),
          closedAt: new Date(),
          updatedAt: new Date(),
        });

      mockPrismaService.scholarshipRound.update.mockResolvedValueOnce({
        id: 1,
      });
      mockPrismaService.auditLog.create.mockResolvedValueOnce({ id: 1 });

      const result = await service.closeRound(
        1,
        { acknowledged: true, acknowledgedCount: 1 },
        99,
      );

      expect(mockPrismaService.scholarshipRound.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: RoundStatus.CLOSED }),
        }),
      );
      expect(mockPrismaService.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ actorId: 99, roundId: 1 }),
        }),
      );
      expect(result.status).toBe(RoundStatus.CLOSED);
    });
  });

  describe('Scholarship Allocation Methods', () => {
    it('should throw NotFoundException if round not found for getAllocationSummary', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce(null);

      await expect(service.getAllocationSummary(999)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should calculate allocation summary and applicant ranks correctly', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        name: 'รอบที่ 1',
        status: RoundStatus.CLOSED,
        allocation: {
          id: 10,
          roundId: 1,
          totalBudget: 100000,
          status: 'EDITING',
          statusChangedAt: new Date(),
          allocations: [{ applicantId: 101, isAwarded: true, amount: 20000 }],
        },
        applicants: [
          {
            id: 101,
            studentCode: '663040001-2',
            titlePrefix: 'นาย',
            firstName: 'สมชาย',
            lastName: 'เรียนดี',
            faculty: 'วิศวกรรมศาสตร์',
            major: 'คอมพิวเตอร์',
            studyYear: 3,
            gpa: 3.5,
            evaluations: [{ totalScore: 85 }],
            contact: { citizenIdMasked: '1-4099-XXXXX-XX-4' },
          },
        ],
      });

      const res = await service.getAllocationSummary(1);
      expect(res.success).toBe(true);
      expect(res.data.totalBudget).toBe(100000);
      expect(res.data.allocatedAmount).toBe(20000);
      expect(res.data.remainingBudget).toBe(80000);
      expect(res.data.recipientsCount).toBe(1);
      expect(res.data.allocations[0].isAwarded).toBe(true);
      expect(res.data.allocations[0].rank).toBe(1);
    });

    it('should reject budget < 0 in setRoundBudget', async () => {
      await expect(
        service.setRoundBudget(1, { totalBudget: -500 }),
      ).rejects.toThrow(BusinessException);
    });

    it('should reject saveAllocations when allocated amount exceeds total budget', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        allocation: {
          id: 10,
          roundId: 1,
          totalBudget: 10000,
          status: 'EDITING',
        },
      });
      mockPrismaService.applicant.findMany.mockResolvedValueOnce([{ id: 101 }]);

      await expect(
        service.saveAllocations(1, {
          allocations: [
            { applicantId: 101, isAwarded: true, amount: 20000 }, // 20,000 > 10,000
          ],
        }),
      ).rejects.toThrow(BusinessException);
    });

    it('should reject saveAllocations when isAwarded is true and amount is 0', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        allocation: {
          id: 10,
          roundId: 1,
          totalBudget: 50000,
          status: 'EDITING',
        },
        amountOptions: [{ id: 1, amount: 5000, sortOrder: 1 }],
      });

      await expect(
        service.saveAllocations(1, {
          allocations: [{ applicantId: 101, isAwarded: true, amount: 0 }],
        }),
      ).rejects.toThrow(BusinessException);
    });

    it('should reject saveAllocations when amount is not in configured amountOptions', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        allocation: {
          id: 10,
          roundId: 1,
          totalBudget: 50000,
          status: 'EDITING',
        },
        amountOptions: [
          { id: 1, amount: 5000, sortOrder: 1 },
          { id: 2, amount: 10000, sortOrder: 2 },
        ],
      });

      await expect(
        service.saveAllocations(1, {
          allocations: [{ applicantId: 101, isAwarded: true, amount: 7500 }],
        }),
      ).rejects.toThrow(BusinessException);
    });

    it('should update allocation amount options regardless of round status', async () => {
      mockPrismaService.scholarshipRound.findUnique
        .mockResolvedValueOnce({
          id: 1,
          status: RoundStatus.CLOSED,
          amountOptions: [{ id: 1, amount: 5000, sortOrder: 1 }],
        })
        .mockResolvedValueOnce({
          id: 1,
          name: 'รอบ 1',
          status: RoundStatus.CLOSED,
          applicants: [],
          allocation: {
            id: 10,
            roundId: 1,
            totalBudget: 50000,
            status: 'EDITING',
            statusChangedAt: null,
            allocations: [],
          },
          amountOptions: [
            { id: 2, amount: 5000, sortOrder: 1 },
            { id: 3, amount: 15000, sortOrder: 2 },
          ],
        });

      const res = await service.updateAllocationAmountOptions(1, {
        options: [{ amount: 5000 }, { amount: 15000 }],
      });

      expect(
        mockPrismaService.allocationAmountOption.deleteMany,
      ).toHaveBeenCalledWith({
        where: { roundId: 1 },
      });
      expect(
        mockPrismaService.allocationAmountOption.createMany,
      ).toHaveBeenCalled();
      expect(res.data.amountOptions).toHaveLength(2);
    });

    it('should reject saveAllocations when total awarded recipients exceed maxRecipients', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        allocation: {
          id: 10,
          roundId: 1,
          totalBudget: 100000,
          maxRecipients: 2,
          status: 'EDITING',
        },
        amountOptions: [{ id: 1, amount: 5000, sortOrder: 1 }],
      });
      mockPrismaService.applicant.findMany.mockResolvedValueOnce([
        { id: 102 },
        { id: 103 },
      ]);
      // 1 person already awarded in DB + 2 in payload = 3 > maxRecipients (2)
      mockPrismaService.allocation.findMany.mockResolvedValueOnce([
        { applicantId: 101, isAwarded: true, amount: 5000 },
      ]);

      await expect(
        service.saveAllocations(1, {
          allocations: [
            { applicantId: 102, isAwarded: true, amount: 5000 },
            { applicantId: 103, isAwarded: true, amount: 5000 },
          ],
        }),
      ).rejects.toThrow(BusinessException);
    });

    it('should reject updateRoundQuota when new totalBudget is below already allocated amount', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        allocation: {
          id: 10,
          roundId: 1,
          totalBudget: 50000,
          maxRecipients: 5,
          status: 'EDITING',
          allocations: [{ applicantId: 101, isAwarded: true, amount: 15000 }],
        },
        amountOptions: [],
      });

      await expect(
        service.updateRoundQuota(1, { totalBudget: 10000 }),
      ).rejects.toThrow(BusinessException);
    });

    it('should reject updateRoundQuota when new maxRecipients is below already awarded count', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        allocation: {
          id: 10,
          roundId: 1,
          totalBudget: 50000,
          maxRecipients: 5,
          status: 'EDITING',
          allocations: [
            { applicantId: 101, isAwarded: true, amount: 5000 },
            { applicantId: 102, isAwarded: true, amount: 5000 },
          ],
        },
        amountOptions: [],
      });

      await expect(
        service.updateRoundQuota(1, { maxRecipients: 1 }),
      ).rejects.toThrow(BusinessException);
    });
  });

  describe('deleteDraftRound', () => {
    it('should throw NotFoundException if round does not exist', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce(null);

      await expect(service.deleteDraftRound(999)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw BusinessException if round is OPEN', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        status: RoundStatus.OPEN,
        _count: { applicants: 5 },
      });

      await expect(service.deleteDraftRound(1)).rejects.toThrow(
        BusinessException,
      );
    });

    it('should throw BusinessException if round is CLOSED', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        status: RoundStatus.CLOSED,
        _count: { applicants: 5 },
      });

      await expect(service.deleteDraftRound(1)).rejects.toThrow(
        BusinessException,
      );
    });

    it('should successfully delete DRAFT round and cascade its relations', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        name: 'รอบทดสอบ',
        academicYear: 2569,
        semester: 1,
        status: RoundStatus.DRAFT,
        _count: { applicants: 2 },
      });
      mockPrismaService.user.findUnique.mockResolvedValueOnce({
        id: 99,
      });

      const res = await service.deleteDraftRound(1, 99);

      expect(res.success).toBe(true);
      expect(mockPrismaService.evaluationItem.deleteMany).toHaveBeenCalledWith({
        where: { evaluation: { applicant: { roundId: 1 } } },
      });
      expect(mockPrismaService.evaluation.deleteMany).toHaveBeenCalledWith({
        where: { applicant: { roundId: 1 } },
      });
      expect(
        mockPrismaService.applicantContact.deleteMany,
      ).toHaveBeenCalledWith({
        where: { applicant: { roundId: 1 } },
      });
      expect(
        mockPrismaService.applicantSupportingInfo.deleteMany,
      ).toHaveBeenCalledWith({
        where: { applicant: { roundId: 1 } },
      });
      expect(mockPrismaService.applicant.deleteMany).toHaveBeenCalledWith({
        where: { roundId: 1 },
      });
      expect(mockPrismaService.importBatch.deleteMany).toHaveBeenCalledWith({
        where: { roundId: 1 },
      });
      expect(mockPrismaService.scholarshipRound.delete).toHaveBeenCalledWith({
        where: { id: 1 },
      });
      expect(mockPrismaService.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actorId: 99,
            action: 'ROUND_STATUS_CHANGE',
            detail: expect.objectContaining({ action: 'DELETE_DRAFT_ROUND' }),
          }),
        }),
      );
    });
  });

  describe('reopenRound', () => {
    const openedAt = new Date('2026-01-01T00:00:00.000Z');
    const closedAt = new Date('2026-02-01T00:00:00.000Z');

    const closedRound = {
      id: 7,
      name: 'รอบที่ปิดแล้ว',
      academicYear: 2569,
      semester: 1,
      status: RoundStatus.CLOSED,
      openedAt,
      closedAt,
      criteria: {
        id: 1,
        name: 'เกณฑ์ประเมิน',
        targetScore: 100,
        subCriteria: [{ id: 10, type: SubCriteriaType.SCORED }],
      },
      _count: { applicants: 3 },
      importBatches: [],
      evaluators: [{ evaluator: { isActive: true } }],
      allocation: { status: AllocationStatus.EDITING },
    };

    const reopenedRound = {
      id: 7,
      name: 'รอบที่ปิดแล้ว',
      academicYear: 2569,
      semester: 1,
      status: RoundStatus.OPEN,
      scholarshipTypeId: null,
      criteriaId: 1,
      scholarshipType: null,
      criteria: null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      openedAt,
      closedAt: null,
      updatedAt: new Date('2026-03-01T00:00:00.000Z'),
      _count: { applicants: 3 },
      importBatches: [],
    };

    it('should reopen a CLOSED round, keep openedAt, clear closedAt and write audit', async () => {
      mockPrismaService.scholarshipRound.findUnique
        .mockResolvedValueOnce(closedRound)
        .mockResolvedValueOnce(reopenedRound);

      const result = await service.reopenRound(
        7,
        { reason: '  เปิดรอบเพิ่มเติม  ' },
        1,
      );

      expect(mockPrismaService.$queryRaw).toHaveBeenCalled();
      expect(mockPrismaService.scholarshipRound.update).toHaveBeenCalledWith({
        where: { id: 7 },
        data: { status: RoundStatus.OPEN, closedAt: null },
      });

      const updateData =
        mockPrismaService.scholarshipRound.update.mock.calls[0][0].data;
      expect(updateData).not.toHaveProperty('openedAt');

      expect(mockPrismaService.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actorId: 1,
            action: 'ROUND_STATUS_CHANGE',
            oldValue: {
              status: RoundStatus.CLOSED,
              closedAt,
            },
            newValue: {
              status: RoundStatus.OPEN,
              openedAt,
              closedAt: null,
            },
            detail: expect.objectContaining({
              reason: 'เปิดรอบเพิ่มเติม',
              previousStatus: RoundStatus.CLOSED,
            }),
          }),
        }),
      );

      expect(result.status).toBe(RoundStatus.OPEN);
    });

    it('should reject a non-CLOSED round with INVALID_ROUND_STATUS', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        ...closedRound,
        status: RoundStatus.OPEN,
      });

      await expect(
        service.reopenRound(7, { reason: 'เปิดอีกครั้ง' }, 1),
      ).rejects.toMatchObject({ errorCode: 'INVALID_ROUND_STATUS' });

      expect(mockPrismaService.scholarshipRound.update).not.toHaveBeenCalled();
    });

    it('should block reopening when allocation is FINALIZED', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        ...closedRound,
        allocation: { status: AllocationStatus.FINALIZED },
      });

      await expect(
        service.reopenRound(7, { reason: 'เปิดอีกครั้ง' }, 1),
      ).rejects.toMatchObject({ errorCode: 'ALLOCATION_FINALIZED' });

      expect(mockPrismaService.scholarshipRound.update).not.toHaveBeenCalled();
    });

    it('should require a non-empty reason', async () => {
      await expect(
        service.reopenRound(7, { reason: '   ' }, 1),
      ).rejects.toMatchObject({ errorCode: 'ROUND_REOPEN_REASON_REQUIRED' });

      expect(mockPrismaService.$transaction).not.toHaveBeenCalled();
    });

    it('should reject a reason longer than 500 characters', async () => {
      await expect(
        service.reopenRound(7, { reason: 'x'.repeat(501) }, 1),
      ).rejects.toMatchObject({ errorCode: 'ROUND_REOPEN_REASON_TOO_LONG' });

      expect(mockPrismaService.$transaction).not.toHaveBeenCalled();
    });

    it('should run the open readiness checks again', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        ...closedRound,
        criteria: null,
      });

      await expect(
        service.reopenRound(7, { reason: 'เปิดอีกครั้ง' }, 1),
      ).rejects.toMatchObject({ errorCode: 'ROUND_OPEN_PRECHECK_FAILED' });
    });

    it('should return NOT_FOUND when the round does not exist', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce(null);

      await expect(
        service.reopenRound(999, { reason: 'เปิดอีกครั้ง' }, 1),
      ).rejects.toThrow(NotFoundException);
    });

    it('should expose OPEN status to the evaluator gate after reopening', async () => {
      mockPrismaService.scholarshipRound.findUnique
        .mockResolvedValueOnce(closedRound)
        .mockResolvedValueOnce(reopenedRound)
        .mockResolvedValueOnce(reopenedRound);

      await service.reopenRound(7, { reason: 'เปิดอีกครั้ง' }, 1);

      const evaluatorView = await service.findOne(7, 'EVALUATOR');
      expect(evaluatorView.status).toBe(RoundStatus.OPEN);
    });

    it('should include evaluators when re-running the open readiness checks', async () => {
      mockPrismaService.scholarshipRound.findUnique
        .mockResolvedValueOnce(closedRound)
        .mockResolvedValueOnce(reopenedRound);

      await service.reopenRound(7, { reason: 'เปิดอีกครั้ง' }, 1);

      expect(
        mockPrismaService.scholarshipRound.findUnique.mock.calls[0][0].include,
      ).toMatchObject({
        evaluators: {
          select: { evaluator: { select: { isActive: true } } },
        },
      });
    });
  });

  describe('assignEvaluators round status guard', () => {
    it('should reject when the round is OPEN and not touch assignments', async () => {
      mockPrismaService.scholarshipRound.findUnique.mockResolvedValueOnce({
        id: 1,
        status: RoundStatus.OPEN,
        evaluators: [{ evaluatorId: 2 }],
      });

      await expect(service.assignEvaluators(1, [3], 1)).rejects.toMatchObject({
        errorCode: 'INVALID_ROUND_STATUS',
      });

      expect(
        mockPrismaService.roundEvaluator.deleteMany,
      ).not.toHaveBeenCalled();
      expect(
        mockPrismaService.roundEvaluator.createMany,
      ).not.toHaveBeenCalled();
      expect(mockPrismaService.$transaction).not.toHaveBeenCalled();
    });

    it('should replace evaluators when the round is DRAFT', async () => {
      mockPrismaService.scholarshipRound.findUnique
        .mockResolvedValueOnce({
          id: 1,
          status: RoundStatus.DRAFT,
          evaluators: [{ evaluatorId: 2 }],
        })
        .mockResolvedValueOnce({
          id: 1,
          name: 'ทุนทั่วไป 2569/1',
          academicYear: 2569,
          semester: 1,
          status: RoundStatus.DRAFT,
          criteriaId: null,
          criteria: null,
          _count: { applicants: 0 },
          importBatches: [],
          createdAt: new Date(),
          openedAt: null,
          closedAt: null,
          updatedAt: new Date(),
        });
      mockPrismaService.user.findMany.mockResolvedValueOnce([
        { id: 2 },
        { id: 3 },
      ]);
      mockPrismaService.roundEvaluator.deleteMany.mockResolvedValueOnce({
        count: 1,
      });
      mockPrismaService.roundEvaluator.createMany.mockResolvedValueOnce({
        count: 2,
      });

      await service.assignEvaluators(1, [2, 3], 1);

      expect(mockPrismaService.roundEvaluator.deleteMany).toHaveBeenCalledWith({
        where: { roundId: 1 },
      });
      expect(mockPrismaService.roundEvaluator.createMany).toHaveBeenCalledWith({
        data: [
          { roundId: 1, evaluatorId: 2 },
          { roundId: 1, evaluatorId: 3 },
        ],
      });
    });

    it('should allow replacing evaluators when the round is CLOSED (เตรียมก่อน reopen)', async () => {
      mockPrismaService.scholarshipRound.findUnique
        .mockResolvedValueOnce({
          id: 1,
          status: RoundStatus.CLOSED,
          evaluators: [{ evaluatorId: 2 }],
        })
        .mockResolvedValueOnce({
          id: 1,
          name: 'ทุนทั่วไป 2569/1',
          academicYear: 2569,
          semester: 1,
          status: RoundStatus.CLOSED,
          criteriaId: null,
          criteria: null,
          _count: { applicants: 0 },
          importBatches: [],
          createdAt: new Date(),
          openedAt: new Date(),
          closedAt: new Date(),
          updatedAt: new Date(),
        });
      mockPrismaService.user.findMany.mockResolvedValueOnce([{ id: 3 }]);
      mockPrismaService.roundEvaluator.deleteMany.mockResolvedValueOnce({
        count: 1,
      });
      mockPrismaService.roundEvaluator.createMany.mockResolvedValueOnce({
        count: 1,
      });

      await service.assignEvaluators(1, [3], 1);

      expect(mockPrismaService.roundEvaluator.createMany).toHaveBeenCalledWith({
        data: [{ roundId: 1, evaluatorId: 3 }],
      });
    });
  });
});
