/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-call */
/* eslint-disable @typescript-eslint/no-unsafe-return */
import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { CriteriaService } from './criteria.service';
import { PrismaService } from '../prisma/prisma.service';
import { BusinessException } from '../common/http-exception.filter';
import { CreateCriteriaDto } from './dto/create-criteria.dto';
import { SubCriteriaType, RoundStatus } from '@prisma/client';

describe('CriteriaService', () => {
  let service: CriteriaService;

  const mockPrismaService = {
    criteria: {
      count: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    subCriteria: {
      create: jest.fn(),
      update: jest.fn(),
      deleteMany: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
    $transaction: jest.fn((cb: (tx: any) => any) => cb(mockPrismaService)),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CriteriaService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
      ],
    }).compile();

    service = module.get<CriteriaService>(CriteriaService);
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('should throw SUB_CRITERIA_REQUIRED if subCriteria array is empty', async () => {
      const dto = {
        name: 'เกณฑ์ทดสอบ',
        subCriteria: [],
      };

      try {
        await service.create(dto);
      } catch (err: unknown) {
        const error = err as BusinessException;
        expect(error.errorCode).toBe('SUB_CRITERIA_REQUIRED');
      }
    });

    it('should throw SUB_CRITERIA_TITLE_REQUIRED if sub-criteria title is empty or whitespace', async () => {
      const dto = {
        name: 'เกณฑ์ทดสอบ',
        subCriteria: [
          {
            sortOrder: 1,
            title: '   ',
            type: SubCriteriaType.SCORED,
            maxScore: 100,
          },
        ],
      };

      try {
        await service.create(dto);
      } catch (err: unknown) {
        const error = err as BusinessException;
        expect(error.errorCode).toBe('SUB_CRITERIA_TITLE_REQUIRED');
      }
    });

    it('should throw SCORED_CRITERIA_REQUIRED if no scored sub-criteria (BR-CRT-04)', async () => {
      const dto = {
        name: 'เกณฑ์ทดสอบ',
        subCriteria: [
          {
            sortOrder: 1,
            title: 'ข้อคิดเห็นเพิ่มเติม',
            type: SubCriteriaType.TEXT,
          },
        ],
      };

      await expect(service.create(dto)).rejects.toThrow(BusinessException);
      try {
        await service.create(dto);
      } catch (err: unknown) {
        const error = err as BusinessException;
        expect(error.errorCode).toBe('SCORED_CRITERIA_REQUIRED');
      }
    });

    it('should allow creating criteria without requiring sum=100 or maxScore restriction', async () => {
      mockPrismaService.criteria.findUnique.mockResolvedValueOnce(null);
      mockPrismaService.criteria.create.mockResolvedValueOnce({
        id: 1,
        name: 'เกณฑ์ยืดหยุ่น',
        targetScore: 100,
        createdAt: new Date(),
        updatedAt: new Date(),
        subCriteria: [
          {
            id: 1,
            criteriaId: 1,
            sortOrder: 1,
            title: 'ผลการเรียน',
            type: SubCriteriaType.SCORED,
            maxScore: 60,
            allowComment: false,
          },
          {
            id: 2,
            criteriaId: 1,
            sortOrder: 2,
            title: 'ความประพฤติ',
            type: SubCriteriaType.SCORED,
            maxScore: 30, // Total = 90 (previously threw error)
            allowComment: false,
          },
        ],
      });

      const dto = {
        name: 'เกณฑ์ยืดหยุ่น',
        subCriteria: [
          {
            sortOrder: 1,
            title: 'ผลการเรียน',
            type: SubCriteriaType.SCORED,
            maxScore: 60,
          },
          {
            sortOrder: 2,
            title: 'ความประพฤติ',
            type: SubCriteriaType.SCORED,
            maxScore: 30,
          },
        ],
      };

      const result = await service.create(dto);
      expect(result.id).toBe(1);
    });

    it('should throw TARGET_SCORE_OUT_OF_RANGE if targetScore is not between 1 and 1000 (Scope 1.3.2.4)', async () => {
      const dto = {
        name: 'เกณฑ์ทดสอบ',
        targetScore: 1200,
        subCriteria: [
          {
            sortOrder: 1,
            title: 'ผลการเรียน',
            type: SubCriteriaType.SCORED,
            maxScore: 1200,
          },
        ],
      };

      try {
        await service.create(dto);
      } catch (err: unknown) {
        const error = err as BusinessException;
        expect(error.errorCode).toBe('TARGET_SCORE_OUT_OF_RANGE');
      }
    });

    it('should successfully create criteria with custom targetScore (e.g. 200) (Scope 1.3.2.4)', async () => {
      mockPrismaService.criteria.findUnique.mockResolvedValueOnce(null);
      mockPrismaService.criteria.create.mockResolvedValueOnce({
        id: 20,
        name: 'เกณฑ์ 200 คะแนน',
        targetScore: 200,
        createdAt: new Date(),
        updatedAt: new Date(),
        subCriteria: [
          {
            id: 201,
            criteriaId: 20,
            sortOrder: 1,
            title: 'วิชาการ',
            type: SubCriteriaType.SCORED,
            maxScore: 120,
            allowComment: false,
          },
          {
            id: 202,
            criteriaId: 20,
            sortOrder: 2,
            title: 'สัมภาษณ์',
            type: SubCriteriaType.SCORED,
            maxScore: 80,
            allowComment: true,
          },
        ],
      });

      const result = await service.create({
        name: 'เกณฑ์ 200 คะแนน',
        targetScore: 200,
        subCriteria: [
          {
            sortOrder: 1,
            title: 'วิชาการ',
            type: SubCriteriaType.SCORED,
            maxScore: 120,
          },
          {
            sortOrder: 2,
            title: 'สัมภาษณ์',
            type: SubCriteriaType.SCORED,
            maxScore: 80,
          },
        ],
      });

      expect(result.id).toBe(20);
      expect(result.targetScore).toBe(200);
      expect(result.totalScore).toBe(200);
    });

    it('should throw CRITERIA_NAME_DUPLICATE if name already exists (BR-CRT-01)', async () => {
      mockPrismaService.criteria.findUnique.mockResolvedValueOnce({
        id: 1,
        name: 'เกณฑ์ทุนซ้ำ',
      });

      const dto = {
        name: 'เกณฑ์ทุนซ้ำ',
        subCriteria: [
          {
            sortOrder: 1,
            title: 'ผลการเรียน',
            type: SubCriteriaType.SCORED,
            maxScore: 100,
          },
        ],
      };

      try {
        await service.create(dto);
      } catch (err: unknown) {
        const error = err as BusinessException;
        expect(error.errorCode).toBe('CRITERIA_NAME_DUPLICATE');
      }
    });

    it('should successfully create criteria when sum is exactly 100', async () => {
      mockPrismaService.criteria.findUnique.mockResolvedValueOnce(null);
      mockPrismaService.criteria.create.mockResolvedValueOnce({
        id: 10,
        name: 'เกณฑ์ทุนเรียนดี 2569',
        createdAt: new Date(),
        updatedAt: new Date(),
        subCriteria: [
          {
            id: 101,
            criteriaId: 10,
            sortOrder: 1,
            title: 'ผลการเรียน',
            type: SubCriteriaType.SCORED,
            maxScore: 60,
            allowComment: false,
          },
          {
            id: 102,
            criteriaId: 10,
            sortOrder: 2,
            title: 'กิจกรรมบำเพ็ประโยชน์',
            type: SubCriteriaType.SCORED,
            maxScore: 40,
            allowComment: true,
          },
        ],
      });

      const result = await service.create({
        name: 'เกณฑ์ทุนเรียนดี 2569',
        subCriteria: [
          {
            sortOrder: 1,
            title: 'ผลการเรียน',
            type: SubCriteriaType.SCORED,
            maxScore: 60,
          },
          {
            sortOrder: 2,
            title: 'กิจกรรมบำเพ็ประโยชน์',
            type: SubCriteriaType.SCORED,
            maxScore: 40,
            allowComment: true,
          },
        ],
      });

      expect(result.id).toBe(10);
      expect(result.totalScore).toBe(100);
      expect(result.isLocked).toBe(false);
      expect(result.subCriteria.length).toBe(2);
    });
  });

  describe('update', () => {
    it('should throw CRITERIA_LOCKED if criteria is used in OPEN or CLOSED round (BR-CRT-09)', async () => {
      mockPrismaService.criteria.findUnique.mockResolvedValueOnce({
        id: 1,
        name: 'เกณฑ์ที่ถูกล็อก',
        rounds: [{ status: 'OPEN' }],
        subCriteria: [{ id: 10, type: SubCriteriaType.SCORED, maxScore: 100 }],
      });

      try {
        await service.update(1, {
          name: 'เกณฑ์แก้ไข',
          subCriteria: [
            {
              sortOrder: 1,
              title: 'ผลการเรียน',
              type: SubCriteriaType.SCORED,
              maxScore: 100,
            },
          ],
        });
      } catch (err: unknown) {
        const error = err as BusinessException;
        expect(error.errorCode).toBe('CRITERIA_LOCKED');
      }
    });

    it('should reconcile sub-criteria on successful update', async () => {
      mockPrismaService.criteria.findUnique
        // 1. Initial lookup in update()
        .mockResolvedValueOnce({
          id: 1,
          name: 'เกณฑ์เดิม',
          rounds: [],
          subCriteria: [
            {
              id: 101,
              title: 'ข้อเดิม 1',
              type: SubCriteriaType.SCORED,
              maxScore: 50,
            },
            {
              id: 102,
              title: 'ข้อเดิม 2 ที่จะถูกลบ',
              type: SubCriteriaType.SCORED,
              maxScore: 50,
            },
          ],
        })
        // 2. Duplicate name check (same name, so skipped or returned null)
        // 3. findOne(id) call at the end of update()
        .mockResolvedValueOnce({
          id: 1,
          name: 'เกณฑ์เดิม',
          rounds: [],
          subCriteria: [
            {
              id: 101,
              title: 'ข้อเดิม 1 (อัปเดต)',
              type: SubCriteriaType.SCORED,
              maxScore: 70,
              sortOrder: 1,
            },
            {
              id: 103,
              title: 'ข้อใหม่',
              type: SubCriteriaType.SCORED,
              maxScore: 30,
              sortOrder: 2,
            },
          ],
        });

      const result = await service.update(1, {
        name: 'เกณฑ์เดิม',
        subCriteria: [
          {
            id: 101,
            sortOrder: 1,
            title: 'ข้อเดิม 1 (อัปเดต)',
            type: SubCriteriaType.SCORED,
            maxScore: 70,
          },
          {
            sortOrder: 2,
            title: 'ข้อใหม่',
            type: SubCriteriaType.SCORED,
            maxScore: 30,
          },
        ],
      });

      expect(mockPrismaService.subCriteria.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: [102] }, criteriaId: 1 },
      });
      expect(mockPrismaService.subCriteria.update).toHaveBeenCalled();
      expect(mockPrismaService.subCriteria.create).toHaveBeenCalled();
      expect(result.totalScore).toBe(100);
    });

    it('should throw NotFoundException if criteria to update does not exist', async () => {
      mockPrismaService.criteria.findUnique.mockResolvedValueOnce(null);

      await expect(
        service.update(999, {
          name: 'ไม่มีอยู่จริง',
          subCriteria: [
            {
              sortOrder: 1,
              title: 'ข้อ 1',
              type: SubCriteriaType.SCORED,
              maxScore: 100,
            },
          ],
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw CRITERIA_NAME_DUPLICATE if new name is already taken by another criteria', async () => {
      mockPrismaService.criteria.findUnique
        .mockResolvedValueOnce({
          id: 1,
          name: 'ชื่อเดิม',
          rounds: [],
          subCriteria: [
            { id: 10, type: SubCriteriaType.SCORED, maxScore: 100 },
          ],
        })
        .mockResolvedValueOnce({
          id: 2,
          name: 'ชื่อซ้ำกับ ID อื่น',
        });

      try {
        await service.update(1, {
          name: 'ชื่อซ้ำกับ ID อื่น',
          subCriteria: [
            {
              sortOrder: 1,
              title: 'ข้อ 1',
              type: SubCriteriaType.SCORED,
              maxScore: 100,
            },
          ],
        });
      } catch (err: unknown) {
        const error = err as BusinessException;
        expect(error.errorCode).toBe('CRITERIA_NAME_DUPLICATE');
      }
    });
  });

  describe('findAll', () => {
    it('should return paginated criteria with computed isLocked and totalScore', async () => {
      mockPrismaService.criteria.count.mockResolvedValueOnce(2);
      mockPrismaService.criteria.findMany.mockResolvedValueOnce([
        {
          id: 1,
          name: 'เกณฑ์ที่ 1',
          createdAt: new Date(),
          updatedAt: new Date(),
          rounds: [{ id: 1, name: 'รอบเปิดรับ', status: RoundStatus.OPEN }],
          subCriteria: [
            { id: 10, type: SubCriteriaType.SCORED, maxScore: 70 },
            { id: 11, type: SubCriteriaType.SCORED, maxScore: 30 },
          ],
        },
        {
          id: 2,
          name: 'เกณฑ์ที่ 2 (ร่าง)',
          createdAt: new Date(),
          updatedAt: new Date(),
          rounds: [{ id: 2, name: 'รอบร่าง', status: RoundStatus.DRAFT }],
          subCriteria: [
            { id: 20, type: SubCriteriaType.SCORED, maxScore: 100 },
          ],
        },
      ]);

      const result = await service.findAll({
        page: 1,
        limit: 10,
        search: 'เกณฑ์',
      });

      expect(result.data.length).toBe(2);
      expect(result.data[0].isLocked).toBe(true);
      expect(result.data[0].totalScore).toBe(100);
      expect(result.data[1].isLocked).toBe(false);
      expect(result.data[1].totalScore).toBe(100);
      expect(result.meta.total).toBe(2);
    });
  });

  describe('findOne', () => {
    it('should return criteria detail when found', async () => {
      mockPrismaService.criteria.findUnique.mockResolvedValueOnce({
        id: 1,
        name: 'เกณฑ์ชุดหลัก',
        createdAt: new Date(),
        updatedAt: new Date(),
        rounds: [],
        subCriteria: [
          {
            id: 101,
            sortOrder: 1,
            title: 'ข้อ 1',
            type: SubCriteriaType.SCORED,
            maxScore: 100,
          },
        ],
      });

      const result = await service.findOne(1);

      expect(result.id).toBe(1);
      expect(result.name).toBe('เกณฑ์ชุดหลัก');
      expect(result.isLocked).toBe(false);
      expect(result.totalScore).toBe(100);
      expect(result.subCriteria.length).toBe(1);
    });

    it('should throw NotFoundException if criteria is not found', async () => {
      mockPrismaService.criteria.findUnique.mockResolvedValueOnce(null);

      await expect(service.findOne(999)).rejects.toThrow(NotFoundException);
    });
  });

  // =========================================================================
  // Feature 1 — ตัวเลือกคะแนน (dropdown) ของเกณฑ์ย่อย [BR-EVL-03] [BR-CRT-09]
  // ⚠️ Spec deviation: FR-CRT-13 / คำตัดสิน E1 ไม่ให้เก็บ rubric — ทีมอนุมัติตัวเลือกนี้
  // =========================================================================
  describe('options (Feature 1 — ตัวเลือกคะแนน)', () => {
    /** จับ error แบบไม่ปล่อยให้ test ผ่านแบบว่างเปล่าเมื่อไม่โยน error */
    async function catchCreateError(dto: CreateCriteriaDto): Promise<unknown> {
      let caught: unknown;
      try {
        await service.create(dto);
      } catch (err: unknown) {
        caught = err;
      }
      return caught;
    }

    it('โยน OPTIONS_ONLY_ON_SCORED 422 เมื่อเกณฑ์ย่อยแบบ TEXT มีตัวเลือก', async () => {
      const caught = await catchCreateError({
        name: 'เกณฑ์ทดสอบ',
        subCriteria: [
          // ข้อ SCORED 1 ข้อกัน rule BR-CRT-04 (ต้องมีข้อ Scored) ตัดหน้า
          {
            sortOrder: 1,
            title: 'ข้อ Scored',
            type: SubCriteriaType.SCORED,
            maxScore: 10,
          },
          {
            sortOrder: 2,
            title: 'ข้อความเพิ่มเติม',
            type: SubCriteriaType.TEXT,
            options: [{ label: 'ผ่าน', score: 1 }],
          },
        ],
      });

      expect(caught).toBeInstanceOf(BusinessException);
      const error = caught as BusinessException;
      expect(error.errorCode).toBe('OPTIONS_ONLY_ON_SCORED');
      expect(error.getStatus()).toBe(422);
    });

    it('โยน SCORE_OUT_OF_RANGE 422 เมื่อคะแนนตัวเลือกเกิน maxScore หรือไม่ใช่จำนวนเต็ม', async () => {
      const base = {
        name: 'เกณฑ์ทดสอบ',
        subCriteria: [
          {
            sortOrder: 1,
            title: 'ข้อ 1',
            type: SubCriteriaType.SCORED,
            maxScore: 10,
            options: [] as Array<{ label: string; score: number }>,
          },
        ],
      };

      // (ก) score > maxScore
      base.subCriteria[0].options = [{ label: 'เกิน', score: 11 }];
      const overErr = await catchCreateError(base);
      expect(overErr).toBeInstanceOf(BusinessException);
      expect((overErr as BusinessException).errorCode).toBe(
        'SCORE_OUT_OF_RANGE',
      );
      expect((overErr as BusinessException).getStatus()).toBe(422);
      expect((overErr as BusinessException).params).toEqual({ max: 10 });

      // (ข) ทศนิยม
      base.subCriteria[0].options = [{ label: 'ทศนิยม', score: 5.5 }];
      const floatErr = await catchCreateError(base);
      expect((floatErr as BusinessException).errorCode).toBe(
        'SCORE_OUT_OF_RANGE',
      );

      // (ค) ติดลบ
      base.subCriteria[0].options = [{ label: 'ติดลบ', score: -1 }];
      const negativeErr = await catchCreateError(base);
      expect((negativeErr as BusinessException).errorCode).toBe(
        'SCORE_OUT_OF_RANGE',
      );
    });

    it('โยน 400 BAD_REQUEST + params.messages เมื่อชื่อตัวเลือกว่างหรือซ้ำ', async () => {
      const base = {
        name: 'เกณฑ์ทดสอบ',
        subCriteria: [
          {
            sortOrder: 1,
            title: 'ข้อ 1',
            type: SubCriteriaType.SCORED,
            maxScore: 10,
            options: [] as Array<{ label: string; score: number }>,
          },
        ],
      };

      // (ก) ว่าง/ช่องว่าง
      base.subCriteria[0].options = [{ label: '   ', score: 5 }];
      const emptyErr = await catchCreateError(base);
      expect(emptyErr).toBeInstanceOf(BusinessException);
      expect((emptyErr as BusinessException).errorCode).toBe('BAD_REQUEST');
      expect((emptyErr as BusinessException).getStatus()).toBe(400);
      expect((emptyErr as BusinessException).params?.['messages']).toEqual([
        'หัวข้อ "ข้อ 1": ชื่อตัวเลือกห้ามว่าง',
      ]);

      // (ข) ซ้ำในเกณฑ์ย่อยเดียวกัน (คนละช่องว่างรอบ = ชื่อเดียวกันหลัง trim)
      base.subCriteria[0].options = [
        { label: ' ต่ำ ', score: 5 },
        { label: 'ต่ำ', score: 3 },
      ];
      const dupErr = await catchCreateError(base);
      expect((dupErr as BusinessException).errorCode).toBe('BAD_REQUEST');
      expect((dupErr as BusinessException).params?.['messages']).toEqual([
        'หัวข้อ "ข้อ 1": ชื่อตัวเลือก "ต่ำ" ซ้ำกัน',
      ]);
    });

    it('create persist ตัวเลือก (trim label + sortOrder = ลำดับใน array) ใน transaction เดียว', async () => {
      mockPrismaService.criteria.findUnique.mockResolvedValueOnce(null);
      mockPrismaService.criteria.create.mockResolvedValueOnce({
        id: 1,
        name: 'เกณฑ์มีตัวเลือก',
        targetScore: 100,
        createdAt: new Date(),
        updatedAt: new Date(),
        subCriteria: [],
      });

      await service.create({
        name: 'เกณฑ์มีตัวเลือก',
        subCriteria: [
          {
            sortOrder: 1,
            title: 'ข้อ 1',
            type: SubCriteriaType.SCORED,
            maxScore: 10,
            options: [
              { label: '  ต่ำ  ', score: 0 },
              { label: 'กลาง', score: 5 },
              { label: 'สูง', score: 10 },
            ],
          },
        ],
      });

      const createArgs = mockPrismaService.criteria.create.mock.calls[0][0];
      const subCreate = createArgs['data']['subCriteria']['create'][0];
      expect(subCreate['options']['create']).toEqual([
        { label: 'ต่ำ', score: 0, sortOrder: 1 },
        { label: 'กลาง', score: 5, sortOrder: 2 },
        { label: 'สูง', score: 10, sortOrder: 3 },
      ]);
      // GET ท้ายทางขอ options เรียงตาม sortOrder
      expect(
        createArgs['include']['subCriteria']['include']['options'],
      ).toEqual({ orderBy: { sortOrder: 'asc' } });
      // AuditLog เหมือนเดิมทุกประการ: CRITERIA_CREATE 1 แถว (ไม่เพิ่ม/ไม่เปลี่ยน)
      expect(mockPrismaService.auditLog.create).toHaveBeenCalledTimes(1);
      expect(
        mockPrismaService.auditLog.create.mock.calls[0][0]['data']['action'],
      ).toBe('CRITERIA_CREATE');
    });

    it('create โดยไม่ส่ง options = พฤติกรรมเดิม (ไม่มี key options ใน nested create)', async () => {
      mockPrismaService.criteria.findUnique.mockResolvedValueOnce(null);
      mockPrismaService.criteria.create.mockResolvedValueOnce({
        id: 2,
        name: 'เกณฑ์ไม่มีตัวเลือก',
        targetScore: 100,
        createdAt: new Date(),
        updatedAt: new Date(),
        subCriteria: [],
      });

      await service.create({
        name: 'เกณฑ์ไม่มีตัวเลือก',
        subCriteria: [
          {
            sortOrder: 1,
            title: 'ข้อ 1',
            type: SubCriteriaType.SCORED,
            maxScore: 10,
          },
        ],
      });

      const createArgs = mockPrismaService.criteria.create.mock.calls[0][0];
      const subCreate = createArgs['data']['subCriteria']['create'][0];
      expect(subCreate['options']).toBeUndefined();
    });

    it('update แทนชุดตัวเลือกเดิมทั้งหมด (deleteMany + create ใน tx เดียว)', async () => {
      mockPrismaService.criteria.findUnique
        // 1. ตรวจ Criteria ก่อนเข้า tx
        .mockResolvedValueOnce({
          id: 1,
          name: 'เกณฑ์เดิม',
          rounds: [],
          subCriteria: [
            {
              id: 101,
              title: 'ข้อเดิม',
              type: SubCriteriaType.SCORED,
              maxScore: 10,
            },
          ],
        })
        // 2. findOne(id) ตอนจบ
        .mockResolvedValueOnce({
          id: 1,
          name: 'เกณฑ์เดิม',
          rounds: [],
          subCriteria: [],
        });

      await service.update(1, {
        name: 'เกณฑ์เดิม',
        subCriteria: [
          {
            id: 101,
            sortOrder: 1,
            title: 'ข้อเดิม',
            type: SubCriteriaType.SCORED,
            maxScore: 10,
            options: [{ label: 'ใหม่', score: 7 }],
          },
        ],
      });

      expect(mockPrismaService.subCriteria.update).toHaveBeenCalledWith({
        where: { id: 101 },
        data: expect.objectContaining({
          options: {
            deleteMany: {},
            create: [{ label: 'ใหม่', score: 7, sortOrder: 1 }],
          },
        }),
      });
    });

    it('update โดยส่ง options ว่าง = ล้างตัวเลือกเดิมทั้งหมด (deleteMany อย่างเดียว)', async () => {
      mockPrismaService.criteria.findUnique
        .mockResolvedValueOnce({
          id: 1,
          name: 'เกณฑ์เดิม',
          rounds: [],
          subCriteria: [
            {
              id: 101,
              title: 'ข้อเดิม',
              type: SubCriteriaType.SCORED,
              maxScore: 10,
            },
          ],
        })
        .mockResolvedValueOnce({
          id: 1,
          name: 'เกณฑ์เดิม',
          rounds: [],
          subCriteria: [],
        });

      await service.update(1, {
        name: 'เกณฑ์เดิม',
        subCriteria: [
          {
            id: 101,
            sortOrder: 1,
            title: 'ข้อเดิม',
            type: SubCriteriaType.SCORED,
            maxScore: 10,
            options: [],
          },
        ],
      });

      expect(mockPrismaService.subCriteria.update).toHaveBeenCalledWith({
        where: { id: 101 },
        data: expect.objectContaining({
          options: { deleteMany: {} },
        }),
      });
    });

    it('update โดยไม่ส่ง options = คงตัวเลือกเดิมไว้ (ไม่ลบ)', async () => {
      mockPrismaService.criteria.findUnique
        .mockResolvedValueOnce({
          id: 1,
          name: 'เกณฑ์เดิม',
          rounds: [],
          subCriteria: [
            {
              id: 101,
              title: 'ข้อเดิม',
              type: SubCriteriaType.SCORED,
              maxScore: 10,
            },
          ],
        })
        .mockResolvedValueOnce({
          id: 1,
          name: 'เกณฑ์เดิม',
          rounds: [],
          subCriteria: [],
        });

      await service.update(1, {
        name: 'เกณฑ์เดิม',
        subCriteria: [
          {
            id: 101,
            sortOrder: 1,
            title: 'ข้อเดิม',
            type: SubCriteriaType.SCORED,
            maxScore: 10,
          },
        ],
      });

      const updateArgs = mockPrismaService.subCriteria.update.mock.calls[0][0];
      expect(updateArgs.data.options).toBeUndefined();
    });

    it('findOne ส่ง include options เรียงตาม sortOrder (ไม่แตะ rule CRITERIA_LOCKED)', async () => {
      mockPrismaService.criteria.findUnique.mockResolvedValueOnce({
        id: 1,
        name: 'เกณฑ์ชุดหลัก',
        createdAt: new Date(),
        updatedAt: new Date(),
        rounds: [],
        subCriteria: [],
      });

      const result = await service.findOne(1);

      const args = mockPrismaService.criteria.findUnique.mock.calls[0][0];
      expect(args['include']['subCriteria']['include']['options']).toEqual({
        orderBy: { sortOrder: 'asc' },
      });
      expect(result.isLocked).toBe(false);
    });
  });
});
