import { Injectable, NotFoundException, HttpStatus } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCriteriaDto } from './dto/create-criteria.dto';
import { UpdateCriteriaDto } from './dto/update-criteria.dto';
import { BusinessException } from '../common/http-exception.filter';
import {
  SubCriteriaType,
  RoundStatus,
  AuditAction,
  Prisma,
} from '@prisma/client';

/** ตัวเลือกคะแนน 1 รายการจาก DTO (feature 1) */
interface SubCriteriaOptionInput {
  label: string;
  score: number;
}

/** หัวข้อเกณฑ์ย่อยที่ใช้ตรวจกฎ (validateCriteriaRules รับได้ทั้ง create/update) */
interface SubCriteriaRuleInput {
  title?: string;
  type: SubCriteriaType;
  maxScore?: number;
  options?: SubCriteriaOptionInput[];
}

@Injectable()
export class CriteriaService {
  constructor(private readonly prisma: PrismaService) {}

  private validateCriteriaRules(
    subCriteria: SubCriteriaRuleInput[],
    targetScore: number = 100,
  ) {
    if (
      !targetScore ||
      typeof targetScore !== 'number' ||
      !Number.isInteger(targetScore) ||
      targetScore < 1 ||
      targetScore > 1000
    ) {
      throw new BusinessException({
        errorCode: 'TARGET_SCORE_OUT_OF_RANGE',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: 'คะแนนรวมเป้าหมายต้องเป็นจำนวนเต็มตั้งแต่ 1 ถึง 1,000',
      });
    }

    if (!subCriteria || subCriteria.length === 0) {
      throw new BusinessException({
        errorCode: 'SUB_CRITERIA_REQUIRED',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: 'เกณฑ์ต้องมีรายการเกณฑ์ย่อยอย่างน้อย 1 ข้อ',
      });
    }

    // Check that every sub-criteria has a non-empty title
    for (const item of subCriteria) {
      if (!item.title || item.title.trim().length === 0) {
        throw new BusinessException({
          errorCode: 'SUB_CRITERIA_TITLE_REQUIRED',
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
          message: 'กรุณาระบุชื่อหัวข้อเกณฑ์ย่อยให้ครบทุกข้อ',
        });
      }
    }

    const scoredItems = subCriteria.filter(
      (item) => item.type === SubCriteriaType.SCORED,
    );

    // BR-CRT-04 (FR-CRT-06): Must have at least 1 SCORED item
    if (scoredItems.length === 0) {
      throw new BusinessException({
        errorCode: 'SCORED_CRITERIA_REQUIRED',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: 'เกณฑ์ต้องมีข้อแบบ Scored อย่างน้อย 1 ข้อ',
      });
    }

    // Feature 1: ตรวจตัวเลือกคะแนนของเกณฑ์ย่อย (ถ้ามีส่งมา)
    this.validateSubCriteriaOptions(subCriteria);
  }

  /**
   * ตรวจตัวเลือกคะแนน (dropdown) ของเกณฑ์ย่อย — Feature 1
   *
   * กฎ:
   * - มีตัวเลือกได้เฉพาะเกณฑ์ย่อยแบบ SCORED -> 422 OPTIONS_ONLY_ON_SCORED
   * - score ต้องเป็นจำนวนเต็ม 0..maxScore (maxScore ว่าง = ไม่จำกัดบน)
   *   [BR-EVL-03] -> 422 SCORE_OUT_OF_RANGE
   * - label ห้ามว่าง และห้ามซ้ำในเกณฑ์ย่อยเดียวกัน
   *   -> 400 BAD_REQUEST + params.messages (รูปเดียวกับ evaluation module)
   *
   * ⚠️ Spec deviation: FR-CRT-13 / คำตัดสิน E1 ไม่ให้เก็บ rubric ในเกณฑ์ย่อย
   *    แต่ทีมอนุมัติตัวเลือกคะแนนนี้ (ดู report.md "spec deviations")
   *
   * ลำดับตรวจ: type -> score (โยนทันที) -> label (รวบรวมแล้วโยนทีเดียว)
   */
  private validateSubCriteriaOptions(
    subCriteria: SubCriteriaRuleInput[],
  ): void {
    const messages: string[] = [];

    for (const item of subCriteria) {
      const options = item.options ?? [];
      if (options.length === 0) {
        continue;
      }

      // (1) เกณฑ์ย่อยแบบข้อความห้ามมีตัวเลือกคะแนน
      if (item.type !== SubCriteriaType.SCORED) {
        throw new BusinessException({
          errorCode: 'OPTIONS_ONLY_ON_SCORED',
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
          message: `หัวข้อ "${item.title ?? ''}" แบบไม่มีคะแนนไม่รองรับตัวเลือกคะแนน`,
        });
      }

      const seenLabels = new Set<string>();
      for (const option of options) {
        const score = option.score;
        const maxScore = item.maxScore;
        if (
          typeof score !== 'number' ||
          !Number.isInteger(score) ||
          score < 0 ||
          (typeof maxScore === 'number' && score > maxScore)
        ) {
          throw new BusinessException({
            errorCode: 'SCORE_OUT_OF_RANGE',
            statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
            message:
              'คะแนนของตัวเลือกต้องเป็นจำนวนเต็มตั้งแต่ 0 ถึงคะแนนสูงสุดของเกณฑ์ย่อย',
            params: { max: typeof maxScore === 'number' ? maxScore : null },
          });
        }

        const label = option.label.trim();
        if (label.length === 0) {
          messages.push(`หัวข้อ "${item.title ?? ''}": ชื่อตัวเลือกห้ามว่าง`);
        } else if (seenLabels.has(label)) {
          messages.push(
            `หัวข้อ "${item.title ?? ''}": ชื่อตัวเลือก "${label}" ซ้ำกัน`,
          );
        } else {
          seenLabels.add(label);
        }
      }
    }

    if (messages.length > 0) {
      throw new BusinessException({
        errorCode: 'BAD_REQUEST',
        statusCode: HttpStatus.BAD_REQUEST,
        message: messages.join(', '),
        params: { messages },
      });
    }
  }

  async findAll(query?: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
  }) {
    const page = Number(query?.page) || 1;
    const limit = Number(query?.limit) || 20;
    const skip = (page - 1) * limit;

    const where: Prisma.CriteriaWhereInput = {};
    if (query?.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        {
          subCriteria: {
            some: { title: { contains: query.search, mode: 'insensitive' } },
          },
        },
      ];
    }

    if (query?.status === 'LOCKED') {
      where.rounds = {
        some: {
          status: { in: [RoundStatus.OPEN, RoundStatus.CLOSED] },
        },
      };
    } else if (query?.status === 'UNLOCKED') {
      where.rounds = {
        none: {
          status: { in: [RoundStatus.OPEN, RoundStatus.CLOSED] },
        },
      };
    }

    const [total, items, unlockedCount, lockedCount] = await Promise.all([
      this.prisma.criteria.count({ where }),
      this.prisma.criteria.findMany({
        where,
        skip,
        take: limit,
        orderBy: { id: 'desc' },
        include: {
          subCriteria: {
            orderBy: { sortOrder: 'asc' },
            include: {
              options: { orderBy: { sortOrder: 'asc' } },
            },
          },
          rounds: {
            select: {
              id: true,
              name: true,
              status: true,
            },
          },
        },
      }),
      this.prisma.criteria.count({
        where: {
          rounds: {
            none: {
              status: { in: [RoundStatus.OPEN, RoundStatus.CLOSED] },
            },
          },
        },
      }),
      this.prisma.criteria.count({
        where: {
          rounds: {
            some: {
              status: { in: [RoundStatus.OPEN, RoundStatus.CLOSED] },
            },
          },
        },
      }),
    ]);

    const formattedData = items.map((criteria) => {
      const isLocked = criteria.rounds.some(
        (r) => r.status === RoundStatus.OPEN || r.status === RoundStatus.CLOSED,
      );
      const totalScore = criteria.subCriteria
        .filter((s) => s.type === SubCriteriaType.SCORED)
        .reduce((sum, s) => sum + (s.maxScore || 0), 0);

      return {
        id: criteria.id,
        name: criteria.name,
        targetScore: criteria.targetScore ?? 100,
        isLocked,
        totalScore,
        usedByRounds: criteria.rounds,
        subCriteria: criteria.subCriteria,
        createdAt: criteria.createdAt,
        updatedAt: criteria.updatedAt,
      };
    });

    return {
      data: formattedData,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
        statusCounts: {
          total: unlockedCount + lockedCount,
          unlocked: unlockedCount,
          locked: lockedCount,
        },
      },
    };
  }

  async findOne(id: number, userRole?: string) {
    const criteria = await this.prisma.criteria.findUnique({
      where: { id },
      include: {
        subCriteria: {
          orderBy: { sortOrder: 'asc' },
          include: {
            options: { orderBy: { sortOrder: 'asc' } },
          },
        },
        rounds: {
          select: {
            id: true,
            name: true,
            status: true,
          },
        },
      },
    });

    if (!criteria) {
      throw new NotFoundException({
        errorCode: 'NOT_FOUND',
        message: `ไม่พบเกณฑ์การประเมินรหัส ${id}`,
      });
    }

    // BR-CRT-10: Evaluator can only view if linked to at least one OPEN round
    const isOpenInAnyRound = criteria.rounds.some(
      (r) => r.status === RoundStatus.OPEN,
    );
    if (userRole === 'EVALUATOR' && !isOpenInAnyRound) {
      throw new NotFoundException({
        errorCode: 'NOT_FOUND',
        message: 'ไม่พบเกณฑ์ที่เปิดให้ประเมิน',
      });
    }

    const isLocked = criteria.rounds.some(
      (r) => r.status === RoundStatus.OPEN || r.status === RoundStatus.CLOSED,
    );
    const totalScore = criteria.subCriteria
      .filter((s) => s.type === SubCriteriaType.SCORED)
      .reduce((sum, s) => sum + (s.maxScore || 0), 0);

    return {
      id: criteria.id,
      name: criteria.name,
      targetScore: criteria.targetScore ?? 100,
      isLocked,
      totalScore,
      usedByRounds: criteria.rounds,
      subCriteria: criteria.subCriteria,
      createdAt: criteria.createdAt,
      updatedAt: criteria.updatedAt,
    };
  }

  async create(dto: CreateCriteriaDto) {
    const targetScore = dto.targetScore ?? 100;
    // 1. Validate rules (BR-CRT-04, 05, 06, Scope 1.3.2.4)
    this.validateCriteriaRules(dto.subCriteria, targetScore);

    // 2. Check duplicate name (BR-CRT-01)
    const existing = await this.prisma.criteria.findUnique({
      where: { name: dto.name.trim() },
    });
    if (existing) {
      throw new BusinessException({
        errorCode: 'CRITERIA_NAME_DUPLICATE',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: 'ชื่อเกณฑ์การประเมินซ้ำ กรุณาระบุชื่ออื่น',
      });
    }

    // 3. Create Criteria with SubCriteria in a transaction
    const created = await this.prisma.$transaction(async (tx) => {
      const item = await tx.criteria.create({
        data: {
          name: dto.name.trim(),
          targetScore,
          subCriteria: {
            create: dto.subCriteria.map((sub, idx) => ({
              sortOrder: idx + 1,
              title: sub.title.trim(),
              type: sub.type,
              maxScore:
                sub.type === SubCriteriaType.SCORED ? sub.maxScore : null,
              allowComment:
                sub.type === SubCriteriaType.SCORED
                  ? (sub.allowComment ?? false)
                  : false,
              // Feature 1: สร้างตัวเลือกคะแนนพร้อมกัน (sortOrder = ลำดับใน array)
              ...(sub.options && sub.options.length > 0
                ? {
                    options: {
                      create: sub.options.map((option, optionIdx) => ({
                        label: option.label.trim(),
                        score: option.score,
                        sortOrder: optionIdx + 1,
                      })),
                    },
                  }
                : {}),
            })),
          },
        },
        include: {
          subCriteria: {
            orderBy: { sortOrder: 'asc' },
            include: {
              options: { orderBy: { sortOrder: 'asc' } },
            },
          },
          rounds: {
            select: {
              id: true,
              name: true,
              status: true,
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: null,
          action: AuditAction.CRITERIA_CREATE,
          entityType: 'Criteria',
          entityId: String(item.id),
          newValue: {
            name: item.name,
            subCriteriaCount: item.subCriteria.length,
          },
        },
      });

      return item;
    });

    const totalScore = created.subCriteria
      .filter((s) => s.type === SubCriteriaType.SCORED)
      .reduce((sum, s) => sum + (s.maxScore || 0), 0);

    return {
      id: created.id,
      name: created.name,
      targetScore: created.targetScore ?? targetScore,
      isLocked: false,
      totalScore,
      usedByRounds: [],
      subCriteria: created.subCriteria,
      createdAt: created.createdAt,
      updatedAt: created.updatedAt,
    };
  }

  async update(id: number, dto: UpdateCriteriaDto) {
    // 1. Check if criteria exists and check locked status (BR-CRT-09)
    const existing = await this.prisma.criteria.findUnique({
      where: { id },
      include: {
        rounds: {
          select: { status: true },
        },
        subCriteria: true,
      },
    });

    if (!existing) {
      throw new NotFoundException({
        errorCode: 'NOT_FOUND',
        message: `ไม่พบเกณฑ์การประเมินรหัส ${id}`,
      });
    }

    const isLocked = existing.rounds.some(
      (r) => r.status === RoundStatus.OPEN || r.status === RoundStatus.CLOSED,
    );
    if (isLocked) {
      throw new BusinessException({
        errorCode: 'CRITERIA_LOCKED',
        statusCode: HttpStatus.CONFLICT,
        message: 'เกณฑ์ถูกใช้ในรอบ Open/Closed แล้ว ห้ามแก้ไข',
      });
    }

    const targetScore = dto.targetScore ?? existing.targetScore ?? 100;
    // 2. Validate rules
    this.validateCriteriaRules(dto.subCriteria, targetScore);

    // 3. Check duplicate name if changed
    if (dto.name.trim() !== existing.name) {
      const duplicate = await this.prisma.criteria.findUnique({
        where: { name: dto.name.trim() },
      });
      if (duplicate && duplicate.id !== id) {
        throw new BusinessException({
          errorCode: 'CRITERIA_NAME_DUPLICATE',
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
          message: 'ชื่อเกณฑ์การประเมินซ้ำ กรุณาระบุชื่ออื่น',
        });
      }
    }

    // 4. In-place SubCriteria Update & Reconcile
    const existingSubIds = new Set(existing.subCriteria.map((s) => s.id));
    const submittedSubIds = new Set(
      dto.subCriteria.filter((s) => s.id).map((s) => s.id as number),
    );

    const idsToDelete = [...existingSubIds].filter(
      (subId) => !submittedSubIds.has(subId),
    );

    await this.prisma.$transaction(async (tx) => {
      // Delete removed sub-criteria
      if (idsToDelete.length > 0) {
        await tx.subCriteria.deleteMany({
          where: { id: { in: idsToDelete }, criteriaId: id },
        });
      }

      // Update existing or create new sub-criteria
      for (let idx = 0; idx < dto.subCriteria.length; idx++) {
        const sub = dto.subCriteria[idx];
        const payload = {
          sortOrder: idx + 1,
          title: sub.title.trim(),
          type: sub.type,
          maxScore: sub.type === SubCriteriaType.SCORED ? sub.maxScore : null,
          allowComment:
            sub.type === SubCriteriaType.SCORED
              ? (sub.allowComment ?? false)
              : false,
        };
        // Feature 1: แปลงตัวเลือกคะแนน (sortOrder = ลำดับใน array)
        const optionRows = (sub.options ?? []).map((option, optionIdx) => ({
          label: option.label.trim(),
          score: option.score,
          sortOrder: optionIdx + 1,
        }));

        // undefined = ไม่ได้ส่งมา -> คงตัวเลือกเดิมไว้ (ห้ามลบ)
        // [] = ตั้งใจล้างทั้งหมด -> แทนด้วยชุดว่าง
        // [..] = แทนชุดเดิมทั้งหมด (ลบเก่าแล้วสร้างใหม่ใน tx เดียว)
        const optionsUpdate =
          sub.options === undefined
            ? {}
            : optionRows.length > 0
              ? { options: { deleteMany: {}, create: optionRows } }
              : { options: { deleteMany: {} } };

        if (sub.id && existingSubIds.has(sub.id)) {
          await tx.subCriteria.update({
            where: { id: sub.id },
            data: {
              ...payload,
              ...optionsUpdate,
            },
          });
        } else {
          await tx.subCriteria.create({
            data: {
              ...payload,
              criteriaId: id,
              ...(optionRows.length > 0
                ? { options: { create: optionRows } }
                : {}),
            },
          });
        }
      }

      // Update parent criteria name and targetScore
      await tx.criteria.update({
        where: { id },
        data: {
          name: dto.name.trim(),
          ...(dto.targetScore ? { targetScore: dto.targetScore } : {}),
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: null,
          action: AuditAction.CRITERIA_UPDATE,
          entityType: 'Criteria',
          entityId: String(id),
          oldValue: { name: existing.name },
          newValue: { name: dto.name.trim() },
          detail: {
            subCriteriaCount: dto.subCriteria.length,
          },
        },
      });
    });

    return this.findOne(id);
  }

  async delete(id: number) {
    const existing = await this.prisma.criteria.findUnique({
      where: { id },
      include: {
        rounds: {
          where: {
            status: { in: [RoundStatus.OPEN, RoundStatus.CLOSED] },
          },
          select: { id: true, name: true, status: true },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException({
        errorCode: 'NOT_FOUND',
        message: `ไม่พบเกณฑ์การประเมินรหัส ${id}`,
      });
    }

    if (existing.rounds.length > 0) {
      throw new BusinessException({
        errorCode: 'CRITERIA_LOCKED',
        statusCode: HttpStatus.CONFLICT,
        message:
          'ไม่สามารถลบเกณฑ์ที่ถูกนำไปใช้ในรอบการประเมินที่เปิดหรือปิดรอบแล้วได้',
      });
    }

    return await this.prisma.$transaction(async (tx) => {
      // Disconnect any draft rounds from this criteria
      await tx.scholarshipRound.updateMany({
        where: { criteriaId: id },
        data: { criteriaId: null },
      });

      // Disconnect any scholarship types from this criteria
      await tx.scholarshipType.updateMany({
        where: { defaultCriteriaId: id },
        data: { defaultCriteriaId: null },
      });

      // Delete all sub-criteria
      await tx.subCriteria.deleteMany({
        where: { criteriaId: id },
      });

      // Delete criteria
      return await tx.criteria.delete({
        where: { id },
      });
    });
  }
}
