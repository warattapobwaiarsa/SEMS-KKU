import { Injectable, NotFoundException, HttpStatus } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateScholarshipRoundDto,
  UpdateScholarshipRoundDto,
  LinkCriteriaDto,
  UpdateRoundCriteriaOptionsDto,
  CloseRoundDto,
  ReopenRoundDto,
} from './dto/round.dto';
import { BusinessException } from '../common/http-exception.filter';
import { calculateFinalScore } from '../evaluation/final-score';
import { compareApplicantRanking } from '../evaluation/ranking';
import {
  RoundStatus,
  SubCriteriaType,
  EvaluationStatus,
  AllocationStatus,
  AuditAction,
  Prisma,
  UserRole,
} from '../generated/prisma/client';
import {
  SetBudgetDto,
  SaveAllocationsDto,
  AllocationAmountOptionDto,
  UpdateAllocationOptionsDto,
  UpdateRoundQuotaDto,
} from './dto/allocation.dto';
import { validateSubCriteriaOptions } from '../criteria/sub-criteria-options.util';

interface OpenReadinessRound {
  name: string;
  academicYear: number;
  semester: number;
  criteria: {
    name: string;
    targetScore: number;
    subCriteria: { type: SubCriteriaType; maxScore: number | null }[];
  } | null;
  _count: { applicants: number };
  importBatches: { invalidRows: number }[];
  evaluators?: { evaluator: { isActive: boolean } }[];
}

@Injectable()
export class RoundsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query?: {
    page?: number;
    limit?: number;
    search?: string;
    academicYear?: number;
    semester?: number;
    status?: RoundStatus;
    includeClosed?: boolean;
    userRole?: string;
    userId?: number;
  }) {
    const page = Number(query?.page) || 1;
    const limit = Number(query?.limit) || 20;
    const skip = (page - 1) * limit;

    const baseWhere: Prisma.ScholarshipRoundWhereInput = {};

    if (query?.academicYear) {
      baseWhere.academicYear = Number(query.academicYear);
    }
    if (query?.semester) {
      baseWhere.semester = Number(query.semester);
    }
    if (query?.search) {
      baseWhere.name = { contains: query.search, mode: 'insensitive' };
    }

    const where: Prisma.ScholarshipRoundWhereInput = { ...baseWhere };

    if (query?.userRole === 'EVALUATOR') {
      where.status = query.includeClosed
        ? { in: [RoundStatus.OPEN, RoundStatus.CLOSED] }
        : RoundStatus.OPEN;
      if (query.userId !== undefined) {
        where.evaluators = {
          some: { evaluatorId: query.userId },
        };
      }
    } else if (query?.status) {
      where.status = query.status;
    }

    const [total, items, groupedByStatus] = await Promise.all([
      this.prisma.scholarshipRound.count({ where }),
      this.prisma.scholarshipRound.findMany({
        where,
        skip,
        take: limit,
        orderBy: { id: 'desc' },
        include: {
          scholarshipType: {
            select: {
              id: true,
              name: true,
            },
          },
          criteria: {
            select: {
              id: true,
              name: true,
            },
          },
          _count: {
            select: {
              applicants: true,
            },
          },
        },
      }),
      // Tab counts are global totals per status. They ignore search and
      // academicYear/semester so the numbers stay stable while the user types.
      this.prisma.scholarshipRound.groupBy({
        by: ['status'],
        where: query?.userRole === 'EVALUATOR' ? where : {},
        _count: { _all: true },
      }),
    ]);

    const draftCount =
      groupedByStatus.find((g) => g.status === RoundStatus.DRAFT)?._count
        ._all ?? 0;
    const openCount =
      groupedByStatus.find((g) => g.status === RoundStatus.OPEN)?._count._all ??
      0;
    const closedCount =
      groupedByStatus.find((g) => g.status === RoundStatus.CLOSED)?._count
        ._all ?? 0;

    const formatted = items.map((r) => ({
      id: r.id,
      name: r.name,
      academicYear: r.academicYear,
      semester: r.semester,
      scholarshipTypeId: r.scholarshipTypeId,
      scholarshipTypeName: r.scholarshipType?.name ?? null,
      status: r.status,
      criteriaId: r.criteriaId,
      criteriaName: r.criteria?.name ?? null,
      applicantCount: r._count.applicants,
      createdAt: r.createdAt,
      openedAt: r.openedAt,
      closedAt: r.closedAt,
      updatedAt: r.updatedAt,
    }));

    return {
      data: formatted,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
        statusCounts: {
          total: draftCount + openCount + closedCount,
          draft: draftCount,
          open: openCount,
          closed: closedCount,
        },
      },
    };
  }

  async findOne(id: number, userRole?: string) {
    const round = await this.prisma.scholarshipRound.findUnique({
      where: { id },
      include: {
        scholarshipType: {
          select: {
            id: true,
            name: true,
            description: true,
          },
        },
        criteria: {
          include: {
            subCriteria: {
              orderBy: { sortOrder: 'asc' },
              include: { options: { orderBy: { sortOrder: 'asc' } } },
            },
            // ใช้ตัดสินว่าจะ clone เกณฑ์หรือแก้ในที่เดิมเมื่อบันทึกตัวเลือกคะแนน
            _count: {
              select: { rounds: true, scholarshipTypes: true },
            },
          },
        },
        _count: {
          select: {
            applicants: true,
          },
        },
        importBatches: {
          orderBy: { importedAt: 'desc' },
          take: 1,
        },
        amountOptions: {
          orderBy: { sortOrder: 'asc' },
        },
        allocation: {
          select: {
            totalBudget: true,
            maxRecipients: true,
          },
        },
        evaluators: {
          orderBy: { evaluatorId: 'asc' },
          select: {
            evaluator: {
              select: {
                id: true,
                name: true,
                email: true,
                isActive: true,
              },
            },
          },
        },
      },
    });

    if (!round) {
      throw new NotFoundException({
        errorCode: 'NOT_FOUND',
        message: `ไม่พบรอบทุนการศึกษารหัส ${id}`,
      });
    }

    if (userRole === 'EVALUATOR' && round.status !== RoundStatus.OPEN) {
      throw new NotFoundException({
        errorCode: 'NOT_FOUND',
        message: 'ไม่พบรอบทุนที่เปิดรับประเมิน',
      });
    }

    const latestBatch = round.importBatches[0];

    // บอกหน้าจอว่าจะเกิดการ clone เกณฑ์หรือไม่ก่อนบันทึกตัวเลือกคะแนน
    let criteriaWillClone = false;
    let criteriaResponse = round.criteria;
    if (round.criteria) {
      const { _count: criteriaCounts, ...criteriaFields } = round.criteria;
      criteriaWillClone =
        (criteriaCounts?.rounds ?? 1) > 1 ||
        (criteriaCounts?.scholarshipTypes ?? 0) > 0;
      // ไม่ส่ง _count ภายใน criteria ออกไปใน response
      criteriaResponse = criteriaFields as typeof round.criteria;
    }

    return {
      id: round.id,
      name: round.name,
      academicYear: round.academicYear,
      semester: round.semester,
      scholarshipTypeId: round.scholarshipTypeId,
      scholarshipTypeName: round.scholarshipType?.name ?? null,
      scholarshipType: round.scholarshipType,
      status: round.status,
      criteriaId: round.criteriaId,
      criteria: criteriaResponse,
      criteriaWillClone,
      amountOptions: (round.amountOptions ?? []).map((opt) => ({
        id: opt.id,
        amount: Number(opt.amount),
        sortOrder: opt.sortOrder,
      })),
      totalBudget: round.allocation ? Number(round.allocation.totalBudget) : 0,
      maxRecipients: round.allocation?.maxRecipients ?? null,
      applicantCount: round._count.applicants,
      lastInvalidRowsCount: latestBatch ? latestBatch.invalidRows : 0,
      evaluators: (round.evaluators ?? []).map((re) => re.evaluator),
      createdAt: round.createdAt,
      openedAt: round.openedAt,
      closedAt: round.closedAt,
      updatedAt: round.updatedAt,
    };
  }

  private normalizeAndValidateAmountOptions(
    options: AllocationAmountOptionDto[] | undefined,
  ): Array<{ amount: number; sortOrder: number }> {
    if (!options || options.length === 0) {
      throw new BusinessException({
        errorCode: 'AMOUNT_OPTIONS_REQUIRED',
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'กรุณากำหนดตัวเลือกจำนวนเงินทุนอย่างน้อย 1 รายการ',
      });
    }

    const seen = new Set<number>();
    const normalized: Array<{ amount: number; sortOrder: number }> = [];

    for (let i = 0; i < options.length; i++) {
      const rawAmount = Number(options[i].amount);
      if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
        throw new BusinessException({
          errorCode: 'INVALID_AMOUNT_OPTION',
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'จำนวนเงินทุนในตัวเลือกต้องมากกว่า 0 บาท',
        });
      }
      const rounded = Number(rawAmount.toFixed(2));
      if (seen.has(rounded)) {
        throw new BusinessException({
          errorCode: 'DUPLICATE_AMOUNT_OPTION',
          statusCode: HttpStatus.BAD_REQUEST,
          message: `จำนวนเงิน ${rounded.toLocaleString()} บาท ซ้ำกันในรอบทุนเดียวกัน`,
        });
      }
      seen.add(rounded);
      normalized.push({
        amount: rounded,
        sortOrder: options[i].sortOrder ?? i + 1,
      });
    }

    return normalized;
  }

  async create(dto: CreateScholarshipRoundDto) {
    if (dto.academicYear < 2550 || dto.academicYear > 2700) {
      throw new BusinessException({
        errorCode: 'ACADEMIC_YEAR_OUT_OF_RANGE',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: 'ปีการศึกษาต้องเป็น พ.ศ. 2550–2700',
      });
    }
    if (dto.semester !== 1 && dto.semester !== 2) {
      throw new BusinessException({
        errorCode: 'SEMESTER_OUT_OF_RANGE',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: 'ภาคเรียนต้องเป็น 1 หรือ 2',
      });
    }

    if (dto.criteria?.subCriteria && dto.criteria.subCriteria.length > 0) {
      const scoredItems = dto.criteria.subCriteria.filter(
        (item) => item.type === SubCriteriaType.SCORED,
      );
      if (scoredItems.length === 0) {
        throw new BusinessException({
          errorCode: 'SCORED_CRITERIA_REQUIRED',
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
          message: 'เกณฑ์ต้องมีข้อแบบ Scored อย่างน้อย 1 ข้อ',
        });
      }

      for (const item of scoredItems) {
        if (!item.maxScore || item.maxScore < 1 || item.maxScore > 1000) {
          throw new BusinessException({
            errorCode: 'MAX_SCORE_OUT_OF_RANGE',
            statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
            message: 'คะแนนเต็มของแต่ละข้อต้องเป็นจำนวนเต็มตั้งแต่ 1 ขึ้นไป',
          });
        }
      }

      const targetScore = dto.criteria.targetScore ?? 100;
      const totalScore = scoredItems.reduce(
        (sum, item) => sum + (Number(item.maxScore) || 0),
        0,
      );
      if (totalScore !== targetScore) {
        throw new BusinessException({
          errorCode: 'CRITERIA_SUM_NOT_100',
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
          message: `ผลรวมคะแนนต้องเท่ากับ ${targetScore} คะแนนพอดี (ปัจจุบัน: ${totalScore} คะแนน)`,
        });
      }
    }

    if (!dto.evaluatorIds || dto.evaluatorIds.length === 0) {
      throw new BusinessException({
        errorCode: 'EVALUATOR_REQUIRED',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: 'กรุณาเลือกผู้ประเมินประจำรอบทุนอย่างน้อย 1 คน',
      });
    }

    const normalizedAmountOptions = this.normalizeAndValidateAmountOptions(
      dto.amountOptions,
    );

    return await this.prisma.$transaction(async (tx) => {
      const validEvaluatorIds = await this.validateEvaluatorIds(
        tx,
        dto.evaluatorIds,
      );
      let criteriaId = dto.criteriaId ?? null;

      if (dto.scholarshipTypeId) {
        const scholarshipType = await tx.scholarshipType.findUnique({
          where: { id: dto.scholarshipTypeId },
        });
        if (!scholarshipType) {
          throw new NotFoundException(
            `ไม่พบประเภททุนรหัส ${dto.scholarshipTypeId}`,
          );
        }
        if (!scholarshipType.isActive) {
          throw new BusinessException({
            errorCode: 'SCHOLARSHIP_TYPE_INACTIVE',
            statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
            message:
              'ประเภททุนนี้ถูกปิดการใช้งาน ไม่สามารถนำมาสร้างรอบทุนใหม่ได้',
          });
        }
        if (!criteriaId && !dto.criteria && scholarshipType.defaultCriteriaId) {
          criteriaId = scholarshipType.defaultCriteriaId;
        }
      }

      if (
        dto.criteria &&
        dto.criteria.subCriteria &&
        dto.criteria.subCriteria.length > 0
      ) {
        const criteriaName =
          dto.criteria.name?.trim() || `เกณฑ์สำหรับ${dto.name.trim()}`;

        const existingCrit = await tx.criteria.findUnique({
          where: { name: criteriaName },
        });
        if (existingCrit) {
          throw new BusinessException({
            errorCode: 'CRITERIA_NAME_DUPLICATE',
            statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
            message: `ชื่อเกณฑ์ "${criteriaName}" มีอยู่แล้วในระบบ กรุณาระบุชื่อเกณฑ์อื่น`,
          });
        }

        const createdCrit = await tx.criteria.create({
          data: {
            name: criteriaName,
            targetScore: dto.criteria.targetScore ?? 100,
            subCriteria: {
              create: dto.criteria.subCriteria.map((sub, idx) => ({
                sortOrder: sub.sortOrder ?? idx + 1,
                title: sub.title.trim(),
                type: sub.type,
                maxScore:
                  sub.type === SubCriteriaType.SCORED
                    ? (sub.maxScore ?? null)
                    : null,
                allowComment:
                  sub.type === SubCriteriaType.SCORED
                    ? (sub.allowComment ?? false)
                    : false,
                // Feature 1: คงตัวเลือกคะแนนไว้เมื่อคัดลอกเกณฑ์เข้าสู่รอบใหม่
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
        });
        criteriaId = createdCrit.id;
      }

      const created = await tx.scholarshipRound.create({
        data: {
          name: dto.name.trim(),
          academicYear: dto.academicYear,
          semester: dto.semester,
          status: RoundStatus.DRAFT,
          scholarshipTypeId: dto.scholarshipTypeId ?? null,
          criteriaId,
          amountOptions: {
            create: normalizedAmountOptions.map((opt) => ({
              amount: new Prisma.Decimal(opt.amount),
              sortOrder: opt.sortOrder,
            })),
          },
          allocation: {
            create: {
              totalBudget: new Prisma.Decimal(dto.totalBudget ?? 0),
              maxRecipients: dto.maxRecipients ?? null,
              status: AllocationStatus.EDITING,
            },
          },
          ...(validEvaluatorIds.length > 0
            ? {
                evaluators: {
                  create: validEvaluatorIds.map((evaluatorId) => ({
                    evaluatorId,
                  })),
                },
              }
            : {}),
        },
        include: {
          scholarshipType: {
            select: { id: true, name: true },
          },
          criteria: {
            select: { id: true, name: true },
          },
          amountOptions: {
            orderBy: { sortOrder: 'asc' },
          },
          allocation: {
            select: {
              totalBudget: true,
              maxRecipients: true,
            },
          },
          evaluators: {
            orderBy: { evaluatorId: 'asc' },
            select: {
              evaluator: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  isActive: true,
                },
              },
            },
          },
        },
      });

      return {
        id: created.id,
        name: created.name,
        academicYear: created.academicYear,
        semester: created.semester,
        scholarshipTypeId: created.scholarshipTypeId,
        scholarshipTypeName: created.scholarshipType?.name ?? null,
        status: created.status,
        criteriaId: created.criteriaId,
        criteriaName: created.criteria?.name ?? null,
        amountOptions: (created.amountOptions ?? []).map((opt) => ({
          id: opt.id,
          amount: Number(opt.amount),
          sortOrder: opt.sortOrder,
        })),
        totalBudget: created.allocation
          ? Number(created.allocation.totalBudget)
          : Number(dto.totalBudget ?? 0),
        maxRecipients:
          created.allocation?.maxRecipients ?? dto.maxRecipients ?? null,
        applicantCount: 0,
        evaluators: (created.evaluators ?? []).map((re) => re.evaluator),
        createdAt: created.createdAt,
        openedAt: created.openedAt,
        closedAt: created.closedAt,
        updatedAt: created.updatedAt,
      };
    });
  }

  async update(id: number, dto: UpdateScholarshipRoundDto) {
    const existing = await this.prisma.scholarshipRound.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException({
        errorCode: 'NOT_FOUND',
        message: `ไม่พบรอบทุนการศึกษารหัส ${id}`,
      });
    }

    if (existing.status !== RoundStatus.DRAFT) {
      throw new BusinessException({
        errorCode: 'INVALID_ROUND_STATUS',
        statusCode: HttpStatus.CONFLICT,
        message: 'แก้ไขข้อมูลรอบทุนได้เฉพาะในสถานะร่าง (Draft) เท่านั้น',
        params: { status: existing.status, action: 'update_round' },
      });
    }

    if (
      dto.academicYear !== undefined &&
      (dto.academicYear < 2550 || dto.academicYear > 2700)
    ) {
      throw new BusinessException({
        errorCode: 'ACADEMIC_YEAR_OUT_OF_RANGE',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: 'ปีการศึกษาต้องเป็น พ.ศ. 2550–2700',
      });
    }

    if (
      dto.semester !== undefined &&
      dto.semester !== 1 &&
      dto.semester !== 2
    ) {
      throw new BusinessException({
        errorCode: 'SEMESTER_OUT_OF_RANGE',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: 'ภาคเรียนต้องเป็น 1 หรือ 2',
      });
    }

    let criteriaIdToUpdate: number | undefined = undefined;

    if (
      dto.scholarshipTypeId !== undefined &&
      dto.scholarshipTypeId !== existing.scholarshipTypeId
    ) {
      if (dto.scholarshipTypeId !== null) {
        const scholarshipType = await this.prisma.scholarshipType.findUnique({
          where: { id: dto.scholarshipTypeId },
        });
        if (!scholarshipType) {
          throw new NotFoundException(
            `ไม่พบประเภททุนรหัส ${dto.scholarshipTypeId}`,
          );
        }
        if (!scholarshipType.isActive) {
          throw new BusinessException({
            errorCode: 'SCHOLARSHIP_TYPE_INACTIVE',
            statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
            message: 'ประเภททุนนี้ถูกปิดการใช้งาน ไม่สามารถนำมาใช้กับรอบทุนได้',
          });
        }

        if (
          scholarshipType.defaultCriteriaId &&
          scholarshipType.defaultCriteriaId !== existing.criteriaId
        ) {
          if (dto.confirmCriteriaReset !== true) {
            throw new BusinessException({
              errorCode: 'CRITERIA_RESET_CONFIRMATION_REQUIRED',
              statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
              message:
                'การเปลี่ยนประเภททุนจะแทนที่เกณฑ์การประเมินด้วยเกณฑ์เริ่มต้นของประเภทใหม่ กรุณายืนยัน',
              params: {
                defaultCriteriaId: scholarshipType.defaultCriteriaId,
              },
            });
          } else {
            criteriaIdToUpdate = scholarshipType.defaultCriteriaId;
          }
        }
      }
    }

    const normalizedAmountOptions =
      dto.amountOptions !== undefined
        ? this.normalizeAndValidateAmountOptions(dto.amountOptions)
        : undefined;

    const updated = await this.prisma.$transaction(async (tx) => {
      if (normalizedAmountOptions) {
        await tx.allocationAmountOption.deleteMany({
          where: { roundId: id },
        });
        await tx.allocationAmountOption.createMany({
          data: normalizedAmountOptions.map((opt) => ({
            roundId: id,
            amount: new Prisma.Decimal(opt.amount),
            sortOrder: opt.sortOrder,
          })),
        });
      }

      if (dto.evaluatorIds !== undefined) {
        const validEvaluatorIds = await this.validateEvaluatorIds(
          tx,
          dto.evaluatorIds,
        );
        await tx.roundEvaluator.deleteMany({ where: { roundId: id } });
        if (validEvaluatorIds.length > 0) {
          await tx.roundEvaluator.createMany({
            data: validEvaluatorIds.map((evaluatorId) => ({
              roundId: id,
              evaluatorId,
            })),
          });
        }
      }

      return tx.scholarshipRound.update({
        where: { id },
        data: {
          ...(dto.name ? { name: dto.name.trim() } : {}),
          ...(dto.academicYear ? { academicYear: dto.academicYear } : {}),
          ...(dto.semester ? { semester: dto.semester } : {}),
          ...(dto.scholarshipTypeId !== undefined
            ? { scholarshipTypeId: dto.scholarshipTypeId }
            : {}),
          ...(criteriaIdToUpdate !== undefined
            ? { criteriaId: criteriaIdToUpdate }
            : {}),
        },
      });
    });

    return this.findOne(updated.id);
  }

  private async validateEvaluatorIds(
    tx: Prisma.TransactionClient,
    evaluatorIds?: number[],
  ): Promise<number[]> {
    if (!evaluatorIds || evaluatorIds.length === 0) {
      return [];
    }
    const uniqueIds = Array.from(new Set(evaluatorIds));
    const validUsers = await tx.user.findMany({
      where: {
        id: { in: uniqueIds },
        role: UserRole.EVALUATOR,
        isActive: true,
      },
      select: { id: true },
    });

    if (validUsers.length !== uniqueIds.length) {
      throw new BusinessException({
        errorCode: 'INVALID_EVALUATOR_SELECTION',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message:
          'พบรายชื่อผู้ประเมินที่ไม่ถูกต้อง ไม่มีอยู่ในระบบ หรือถูกปิดใช้งาน',
      });
    }
    return uniqueIds;
  }

  async assignEvaluators(id: number, evaluatorIds: number[], actorId?: number) {
    if (!evaluatorIds || evaluatorIds.length === 0) {
      throw new BusinessException({
        errorCode: 'EVALUATOR_REQUIRED',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: 'กรุณาเลือกผู้ประเมินประจำรอบทุนอย่างน้อย 1 คน',
      });
    }

    const existing = await this.prisma.scholarshipRound.findUnique({
      where: { id },
      include: {
        evaluators: {
          select: { evaluatorId: true },
        },
      },
    });
    if (!existing) {
      throw new NotFoundException({
        errorCode: 'NOT_FOUND',
        message: `ไม่พบรอบทุนการศึกษารหัส ${id}`,
      });
    }

    // แก้รายชื่อได้เฉพาะก่อนรอบเปิดประเมิน (Draft) หรือหลังปิดรอบ (Closed)
    // เพื่อให้เตรียมผู้ประเมินใหม่ก่อน reopen ได้ แต่ห้ามสลับระหว่างรอบเปิด
    if (
      existing.status !== RoundStatus.DRAFT &&
      existing.status !== RoundStatus.CLOSED
    ) {
      throw new BusinessException({
        errorCode: 'INVALID_ROUND_STATUS',
        statusCode: HttpStatus.CONFLICT,
        message:
          'แก้ไขรายชื่อผู้ประเมินได้เฉพาะรอบที่ยังไม่เปิดประเมิน (Draft) หรือรอบที่ปิดแล้ว (Closed) เท่านั้น',
        params: { status: existing.status, action: 'assign_evaluators' },
      });
    }

    await this.prisma.$transaction(async (tx) => {
      const validIds = await this.validateEvaluatorIds(tx, evaluatorIds);
      const oldIds = existing.evaluators.map((e) => e.evaluatorId);

      await tx.roundEvaluator.deleteMany({ where: { roundId: id } });
      if (validIds.length > 0) {
        await tx.roundEvaluator.createMany({
          data: validIds.map((evaluatorId) => ({
            roundId: id,
            evaluatorId,
          })),
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: actorId ?? null,
          action: AuditAction.ROUND_EVALUATORS_UPDATE,
          entityType: 'ScholarshipRound',
          entityId: String(id),
          roundId: id,
          oldValue: { evaluatorIds: oldIds },
          newValue: { evaluatorIds: validIds },
        },
      });
    });

    return this.findOne(id);
  }

  async linkCriteria(id: number, dto: LinkCriteriaDto) {
    const existing = await this.prisma.scholarshipRound.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException({
        errorCode: 'NOT_FOUND',
        message: `ไม่พบรอบทุนการศึกษารหัส ${id}`,
      });
    }

    if (existing.status !== RoundStatus.DRAFT) {
      throw new BusinessException({
        errorCode: 'INVALID_ROUND_STATUS',
        statusCode: HttpStatus.CONFLICT,
        message:
          'เชื่อมหรือเปลี่ยนเกณฑ์ได้เฉพาะรอบในสถานะร่าง (Draft) เท่านั้น',
        params: { status: existing.status, action: 'link_criteria' },
      });
    }

    if (dto.criteriaId) {
      const criteria = await this.prisma.criteria.findUnique({
        where: { id: dto.criteriaId },
      });
      if (!criteria) {
        throw new NotFoundException({
          errorCode: 'NOT_FOUND',
          message: `ไม่พบเกณฑ์การประเมินรหัส ${dto.criteriaId}`,
        });
      }
    }

    await this.prisma.scholarshipRound.update({
      where: { id },
      data: { criteriaId: dto.criteriaId },
    });

    return this.findOne(id);
  }

  /**
   * แก้ไขตัวเลือกคะแนน (dropdown) ของเกณฑ์ที่ผูกกับรอบ — Feature 1 [BR-EVL-03]
   *
   * ทำทั้งหมดใน transaction เดียว:
   * - ถ้าเกณฑ์ถูกใช้เฉพาะรอบนี้ และไม่ใช่ defaultCriteriaId ของประเภททุนใด
   *   -> แก้ไขในที่เดิม (undefined = คงเดิม, [] = ล้าง, [..] = แทนที่)
   * - มิฉะนั้น -> clone เป็นเกณฑ์เฉพาะรอบ (ชื่อไม่ซ้ำ) แล้วผูกกลับเข้ารอบ
   *   เพื่อไม่กระทบรอบหรือประเภททุนอื่น
   *
   * รอบต้องเป็น DRAFT เท่านั้น (เกณฑ์ที่ถูกใช้ในรอบ OPEN/CLOSED จะไม่ถูกแก้ในที่เดิม
   * เพราะจะถูก clone แทน จึงคงความหมายของ CRITERIA_LOCKED ไว้)
   */
  async updateCriteriaOptions(
    id: number,
    dto: UpdateRoundCriteriaOptionsDto,
    actorId?: number,
  ) {
    await this.prisma.$transaction(async (tx) => {
      const round = await tx.scholarshipRound.findUnique({
        where: { id },
        include: {
          criteria: {
            include: {
              subCriteria: {
                orderBy: { sortOrder: 'asc' },
                include: { options: { orderBy: { sortOrder: 'asc' } } },
              },
            },
          },
        },
      });

      if (!round) {
        throw new NotFoundException({
          errorCode: 'NOT_FOUND',
          message: `ไม่พบรอบทุนการศึกษารหัส ${id}`,
        });
      }

      if (round.status !== RoundStatus.DRAFT) {
        throw new BusinessException({
          errorCode: 'INVALID_ROUND_STATUS',
          statusCode: HttpStatus.CONFLICT,
          message: 'แก้ไขตัวเลือกคะแนนได้เฉพาะรอบในสถานะร่าง (Draft) เท่านั้น',
          params: { status: round.status, action: 'update_criteria_options' },
        });
      }

      if (!round.criteria) {
        throw new BusinessException({
          errorCode: 'CRITERIA_NOT_LINKED',
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
          message: 'รอบทุนนี้ยังไม่ได้เชื่อมโยงเกณฑ์การประเมิน',
        });
      }

      const criteria = round.criteria;
      const subCriteriaById = new Map(
        criteria.subCriteria.map((sub) => [sub.id, sub]),
      );

      const requested = new Map<
        number,
        { label: string; score: number }[] | undefined
      >();
      for (const item of dto.subCriteria) {
        if (!subCriteriaById.has(item.id)) {
          throw new BusinessException({
            errorCode: 'SUBCRITERIA_NOT_FOUND',
            statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
            message: `ไม่พบเกณฑ์ย่อยรหัส ${item.id} ในชุดเกณฑ์ของรอบนี้`,
          });
        }
        requested.set(item.id, item.options);
      }

      // ใช้กฎเดียวกับ CriteriaService ทุกประการ
      validateSubCriteriaOptions(
        criteria.subCriteria.map((sub) => ({
          title: sub.title,
          type: sub.type,
          maxScore: sub.maxScore ?? undefined,
          options: requested.has(sub.id) ? requested.get(sub.id) : undefined,
        })),
      );

      const [roundUsageCount, defaultUsageCount] = await Promise.all([
        tx.scholarshipRound.count({ where: { criteriaId: criteria.id } }),
        tx.scholarshipType.count({
          where: { defaultCriteriaId: criteria.id },
        }),
      ]);
      const mustClone = roundUsageCount > 1 || defaultUsageCount > 0;

      const changedSubIds = criteria.subCriteria
        .filter((sub) => requested.has(sub.id))
        .map((sub) => sub.id);

      if (!mustClone) {
        for (const sub of criteria.subCriteria) {
          const incoming = requested.get(sub.id);
          if (incoming === undefined) continue;

          const optionRows = incoming.map((option, optionIdx) => ({
            label: option.label.trim(),
            score: option.score,
            sortOrder: optionIdx + 1,
          }));

          await tx.subCriteria.update({
            where: { id: sub.id },
            data:
              optionRows.length > 0
                ? { options: { deleteMany: {}, create: optionRows } }
                : { options: { deleteMany: {} } },
          });
        }

        await tx.auditLog.create({
          data: {
            actorId: actorId ?? null,
            action: AuditAction.CRITERIA_UPDATE,
            entityType: 'Criteria',
            entityId: String(criteria.id),
            roundId: id,
            oldValue: { criteriaId: criteria.id, name: criteria.name },
            newValue: { criteriaId: criteria.id, name: criteria.name },
            detail: {
              mode: 'in_place',
              subCriteriaIds: changedSubIds,
            },
          },
        });
      } else {
        const baseName = `${criteria.name} (เฉพาะรอบ ${round.name})`;
        const cloneName = await this.buildUniqueCriteriaName(tx, baseName);

        const clone = await tx.criteria.create({
          data: {
            name: cloneName,
            targetScore: criteria.targetScore ?? 100,
            subCriteria: {
              create: criteria.subCriteria.map((sub) => {
                const incoming = requested.get(sub.id);
                const sourceOptions =
                  incoming === undefined
                    ? sub.options.map((option) => ({
                        label: option.label,
                        score: option.score,
                      }))
                    : incoming;
                const optionRows = sourceOptions.map((option, optionIdx) => ({
                  label: option.label.trim(),
                  score: option.score,
                  sortOrder: optionIdx + 1,
                }));

                return {
                  sortOrder: sub.sortOrder,
                  title: sub.title,
                  type: sub.type,
                  maxScore:
                    sub.type === SubCriteriaType.SCORED ? sub.maxScore : null,
                  allowComment:
                    sub.type === SubCriteriaType.SCORED
                      ? sub.allowComment
                      : false,
                  ...(optionRows.length > 0
                    ? { options: { create: optionRows } }
                    : {}),
                };
              }),
            },
          },
        });

        await tx.scholarshipRound.update({
          where: { id },
          data: { criteriaId: clone.id },
        });

        await tx.auditLog.create({
          data: {
            actorId: actorId ?? null,
            action: AuditAction.CRITERIA_CREATE,
            entityType: 'Criteria',
            entityId: String(clone.id),
            roundId: id,
            oldValue: { criteriaId: criteria.id, name: criteria.name },
            newValue: { criteriaId: clone.id, name: clone.name },
            detail: {
              mode: 'cloned',
              sourceCriteriaId: criteria.id,
              subCriteriaIds: changedSubIds,
            },
          },
        });
      }
    });

    return this.findOne(id);
  }

  /** หาชื่อเกณฑ์ที่ไม่ซ้ำ โดยเติมเลขลำดับท้ายชื่อเมื่อจำเป็น */
  private async buildUniqueCriteriaName(
    tx: Prisma.TransactionClient,
    baseName: string,
  ): Promise<string> {
    let candidate = baseName;
    let suffix = 2;
    while (true) {
      const existing = await tx.criteria.findUnique({
        where: { name: candidate },
        select: { id: true },
      });
      if (!existing) return candidate;
      candidate = `${baseName} (${suffix})`;
      suffix += 1;
    }
  }

  async checkOpenReadiness(id: number) {
    const round = await this.prisma.scholarshipRound.findUnique({
      where: { id },
      include: {
        criteria: {
          include: {
            subCriteria: true,
          },
        },
        _count: {
          select: { applicants: true },
        },
        importBatches: {
          orderBy: { importedAt: 'desc' },
          take: 1,
        },
        amountOptions: {
          orderBy: { sortOrder: 'asc' },
        },
        allocation: {
          select: {
            totalBudget: true,
            maxRecipients: true,
          },
        },
        evaluators: {
          orderBy: { evaluatorId: 'asc' },
          select: {
            evaluator: {
              select: {
                id: true,
                name: true,
                email: true,
                isActive: true,
              },
            },
          },
        },
      },
    });

    if (!round) {
      throw new NotFoundException({
        errorCode: 'NOT_FOUND',
        message: `ไม่พบรอบทุนการศึกษารหัส ${id}`,
      });
    }

    return this.buildOpenReadiness(round);
  }

  private buildOpenReadiness(round: OpenReadinessRound) {
    const reasons: string[] = [];

    // Condition 1: Main Info complete
    if (!round.name || !round.academicYear || !round.semester) {
      reasons.push('ข้อมูลหลักของรอบทุนไม่ครบถ้วน');
    }

    // Condition 2: Applicants >= 1
    if (round._count.applicants < 1) {
      reasons.push('ต้องมีข้อมูลผู้สมัครอย่างน้อย 1 คนในรอบทุน');
    }

    // Condition 3: Criteria linked and sum = 100
    if (!round.criteria) {
      reasons.push('ยังไม่ได้เชื่อมโยงเกณฑ์การประเมิน');
    } else {
      const scoredItems = round.criteria.subCriteria.filter(
        (s) => s.type === SubCriteriaType.SCORED,
      );
      if (scoredItems.length === 0) {
        reasons.push('เกณฑ์ที่เชื่อมโยงต้องมีหัวข้อแบบมีคะแนนอย่างน้อย 1 ข้อ');
      } else {
        const totalScore = scoredItems.reduce(
          (sum, item) => sum + (item.maxScore ?? 0),
          0,
        );
        if (totalScore !== round.criteria.targetScore) {
          reasons.push(
            `ผลรวมคะแนนสูงสุดของเกณฑ์ย่อยแบบมีคะแนนต้องเท่ากับคะแนนรวมเป้าหมาย (${round.criteria.targetScore})`,
          );
        }
      }
    }

    // Condition 4: At least 1 active evaluator assigned
    const activeEvaluatorsCount =
      round.evaluators?.filter((e) => e.evaluator.isActive).length ?? 0;
    if (activeEvaluatorsCount < 1) {
      reasons.push(
        'กรุณากำหนดผู้ประเมินประจำรอบทุนที่เปิดใช้งานอยู่อย่างน้อย 1 คน',
      );
    }

    const latestBatch = round.importBatches[0];
    const isReady = reasons.length === 0;

    return {
      isReady,
      reasons,
      applicantCount: round._count.applicants,
      criteriaName: round.criteria?.name ?? null,
      targetScore: round.criteria?.targetScore ?? 100,
      lastInvalidRowsCount: latestBatch ? latestBatch.invalidRows : 0,
    };
  }

  async openRound(id: number, actorId?: number) {
    const check = await this.checkOpenReadiness(id);
    if (!check.isReady) {
      throw new BusinessException({
        errorCode: 'ROUND_OPEN_PRECHECK_FAILED',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: 'ไม่ผ่านเงื่อนไขการเปิดรอบทุน',
        params: { reasons: check.reasons },
      });
    }

    await this.prisma.$transaction(async (tx) => {
      const round = await tx.scholarshipRound.findUnique({
        where: { id },
      });
      if (!round || round.status !== RoundStatus.DRAFT) {
        throw new BusinessException({
          errorCode: 'INVALID_ROUND_STATUS',
          statusCode: HttpStatus.CONFLICT,
          message: 'เปิดรอบได้เฉพาะรอบในสถานะร่าง (Draft) เท่านั้น',
          params: { status: round?.status, action: 'open_round' },
        });
      }

      const openedAt = new Date();
      await tx.scholarshipRound.update({
        where: { id },
        data: {
          status: RoundStatus.OPEN,
          openedAt,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: actorId ?? null,
          action: AuditAction.ROUND_STATUS_CHANGE,
          entityType: 'ScholarshipRound',
          entityId: String(id),
          roundId: id,
          oldValue: { status: RoundStatus.DRAFT },
          newValue: { status: RoundStatus.OPEN, openedAt },
          detail: { applicantCount: check.applicantCount },
        },
      });
    });

    return this.findOne(id);
  }

  async reopenRound(id: number, dto: ReopenRoundDto, actorId?: number) {
    const reason = dto.reason?.trim() ?? '';

    if (!reason) {
      throw new BusinessException({
        errorCode: 'ROUND_REOPEN_REASON_REQUIRED',
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'กรุณาระบุเหตุผลในการเปิดรอบอีกครั้ง',
      });
    }

    if (reason.length > 500) {
      throw new BusinessException({
        errorCode: 'ROUND_REOPEN_REASON_TOO_LONG',
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'เหตุผลในการเปิดรอบอีกครั้งต้องไม่เกิน 500 ตัวอักษร',
        params: { maxLength: 500 },
      });
    }

    await this.prisma.$transaction(async (tx) => {
      // Lock the round row so two admins cannot reopen/close it concurrently.
      await tx.$queryRaw`SELECT id FROM scholarship_rounds WHERE id = ${id} FOR UPDATE`;

      const round = await tx.scholarshipRound.findUnique({
        where: { id },
        include: {
          criteria: {
            include: {
              subCriteria: true,
            },
          },
          _count: {
            select: { applicants: true },
          },
          importBatches: {
            orderBy: { importedAt: 'desc' },
            take: 1,
          },
          allocation: {
            select: { status: true },
          },
          evaluators: {
            select: { evaluator: { select: { isActive: true } } },
          },
        },
      });

      if (!round) {
        throw new NotFoundException({
          errorCode: 'NOT_FOUND',
          message: `ไม่พบรอบทุนการศึกษารหัส ${id}`,
        });
      }

      if (round.status !== RoundStatus.CLOSED) {
        throw new BusinessException({
          errorCode: 'INVALID_ROUND_STATUS',
          statusCode: HttpStatus.CONFLICT,
          message: 'เปิดรอบอีกครั้งได้เฉพาะรอบที่ปิดแล้ว (Closed) เท่านั้น',
          params: { status: round.status, action: 'reopen_round' },
        });
      }

      if (round.allocation?.status === AllocationStatus.FINALIZED) {
        throw new BusinessException({
          errorCode: 'ALLOCATION_FINALIZED',
          statusCode: HttpStatus.CONFLICT,
          message:
            'ไม่สามารถเปิดรอบอีกครั้งได้ เนื่องจากการจัดสรรทุนถูกยืนยันผลแล้ว',
          params: { allocationStatus: round.allocation.status },
        });
      }

      const check = this.buildOpenReadiness(round);
      if (!check.isReady) {
        throw new BusinessException({
          errorCode: 'ROUND_OPEN_PRECHECK_FAILED',
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
          message: 'ไม่ผ่านเงื่อนไขการเปิดรอบทุน',
          params: { reasons: check.reasons },
        });
      }

      const reopenedAt = new Date();
      await tx.scholarshipRound.update({
        where: { id },
        data: {
          status: RoundStatus.OPEN,
          // Keep the first openedAt; only clear the close timestamp.
          closedAt: null,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: actorId ?? null,
          action: AuditAction.ROUND_STATUS_CHANGE,
          entityType: 'ScholarshipRound',
          entityId: String(id),
          roundId: id,
          oldValue: {
            status: RoundStatus.CLOSED,
            closedAt: round.closedAt,
          },
          newValue: {
            status: RoundStatus.OPEN,
            openedAt: round.openedAt,
            closedAt: null,
          },
          detail: {
            reason,
            previousStatus: RoundStatus.CLOSED,
            reopenedAt,
            applicantCount: check.applicantCount,
          },
        },
      });
    });

    return this.findOne(id);
  }

  async checkCloseStatus(id: number) {
    const round = await this.prisma.scholarshipRound.findUnique({
      where: { id },
      include: {
        applicants: {
          select: {
            id: true,
            studentCode: true,
            titlePrefix: true,
            firstName: true,
            lastName: true,
            evaluations: {
              where: { status: EvaluationStatus.SUBMITTED },
              select: { id: true },
            },
          },
        },
      },
    });

    if (!round) {
      throw new NotFoundException({
        errorCode: 'NOT_FOUND',
        message: `ไม่พบรอบทุนการศึกษารหัส ${id}`,
      });
    }

    const unsubmittedApplicants = round.applicants
      .filter((a) => a.evaluations.length === 0)
      .map((a) => ({
        applicantId: a.id,
        studentCode: a.studentCode,
        titlePrefix: a.titlePrefix,
        firstName: a.firstName,
        lastName: a.lastName,
      }));

    return {
      roundId: id,
      unsubmittedCount: unsubmittedApplicants.length,
      applicants: unsubmittedApplicants,
    };
  }

  async closeRound(id: number, dto: CloseRoundDto, actorId?: number) {
    await this.prisma.$transaction(async (tx) => {
      const round = await tx.scholarshipRound.findUnique({
        where: { id },
        include: {
          applicants: {
            select: {
              id: true,
              studentCode: true,
              titlePrefix: true,
              firstName: true,
              lastName: true,
              evaluations: {
                where: { status: EvaluationStatus.SUBMITTED },
                select: { id: true },
              },
            },
          },
        },
      });

      if (!round || round.status !== RoundStatus.OPEN) {
        throw new BusinessException({
          errorCode: 'INVALID_ROUND_STATUS',
          statusCode: HttpStatus.CONFLICT,
          message: 'ปิดรอบได้เฉพาะรอบในสถานะเปิดรับสมัคร (Open) เท่านั้น',
          params: { status: round?.status, action: 'close_round' },
        });
      }

      const unsubmittedApplicants = round.applicants
        .filter((a) => a.evaluations.length === 0)
        .map((a) => ({
          applicantId: a.id,
          studentCode: a.studentCode,
          titlePrefix: a.titlePrefix,
          firstName: a.firstName,
          lastName: a.lastName,
        }));

      const unsubmittedCount = unsubmittedApplicants.length;

      if (unsubmittedCount > 0) {
        if (!dto.acknowledged || dto.acknowledgedCount === undefined) {
          throw new BusinessException({
            errorCode: 'ROUND_CLOSE_ACK_REQUIRED',
            statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
            message:
              'มีผู้สมัครที่ยังไม่มีผลประเมิน ต้องกดยืนยันรับทราบก่อนปิดรอบ',
            params: {
              count: unsubmittedCount,
              applicants: unsubmittedApplicants,
            },
          });
        }

        if (dto.acknowledgedCount !== unsubmittedCount) {
          throw new BusinessException({
            errorCode: 'ROUND_CLOSE_STATE_CHANGED',
            statusCode: HttpStatus.CONFLICT,
            message:
              'จำนวนผู้สมัครที่ไม่มีผลประเมินเปลี่ยนแปลงไปจากที่รับทราบ กรุณาตรวจสอบใหม่',
            params: {
              count: unsubmittedCount,
              applicants: unsubmittedApplicants,
            },
          });
        }
      }

      const closedAt = new Date();
      await tx.scholarshipRound.update({
        where: { id },
        data: {
          status: RoundStatus.CLOSED,
          closedAt,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: actorId ?? null,
          action: AuditAction.ROUND_STATUS_CHANGE,
          entityType: 'ScholarshipRound',
          entityId: String(id),
          roundId: id,
          oldValue: { status: RoundStatus.OPEN },
          newValue: { status: RoundStatus.CLOSED, closedAt },
          detail: {
            unsubmittedCount,
            acknowledged: dto.acknowledged ?? false,
          },
        },
      });
    });

    return this.findOne(id);
  }

  async getAllocationSummary(roundId: number) {
    const round = await this.prisma.scholarshipRound.findUnique({
      where: { id: roundId },
      include: {
        applicants: {
          include: {
            contact: true,
            evaluations: {
              where: { status: EvaluationStatus.SUBMITTED },
              select: { status: true, totalScore: true },
            },
            allocation: true,
          },
        },
        allocation: {
          include: {
            allocations: true,
          },
        },
        amountOptions: {
          orderBy: { sortOrder: 'asc' },
        },
      },
    });

    if (!round) {
      throw new NotFoundException({
        errorCode: 'NOT_FOUND',
        message: `ไม่พบรอบทุนการศึกษารหัส ${roundId}`,
      });
    }

    // Ensure summary exists
    let summary = round.allocation;
    if (!summary) {
      summary = await this.prisma.allocationSummary.create({
        data: {
          roundId,
          totalBudget: new Prisma.Decimal(0),
          status: AllocationStatus.EDITING,
        },
        include: {
          allocations: true,
        },
      });
    }

    // Calculate score and rank for each applicant
    const applicantsWithScore = round.applicants.map((app) => {
      const finalScore = calculateFinalScore(app.evaluations);
      return {
        applicant: app,
        finalScore: finalScore.average,
      };
    });

    applicantsWithScore.sort((a, b) =>
      compareApplicantRanking(
        {
          studentCode: a.applicant.studentCode,
          average: a.finalScore,
        },
        {
          studentCode: b.applicant.studentCode,
          average: b.finalScore,
        },
      ),
    );

    const existingAllocationsMap = new Map<
      number,
      { isAwarded: boolean; amount: number }
    >();
    if (summary.allocations) {
      for (const al of summary.allocations) {
        existingAllocationsMap.set(al.applicantId, {
          isAwarded: al.isAwarded,
          amount: Number(al.amount),
        });
      }
    }

    let allocatedAmount = 0;
    let recipientsCount = 0;

    const applicantItems = applicantsWithScore.map((item, index) => {
      const app = item.applicant;
      const alloc = existingAllocationsMap.get(app.id);
      const isDecided = alloc !== undefined;
      const isAwarded = alloc?.isAwarded ?? false;
      const amount = alloc?.amount ?? 0;

      if (isAwarded) {
        allocatedAmount += amount;
        recipientsCount++;
      }

      return {
        id: app.id,
        applicantId: app.id,
        studentCode: app.studentCode,
        titlePrefix: app.titlePrefix,
        firstName: app.firstName,
        lastName: app.lastName,
        faculty: app.faculty,
        major: app.major,
        studyYear: app.studyYear,
        gpa: Number(app.gpa),
        finalScore: item.finalScore,
        rank: index + 1,
        isAwarded,
        isDecided,
        amount,
        maskedCitizenId: app.contact?.citizenIdMasked ?? '1-xxxx-xxxxx-xx-x',
        phone: app.contact?.phone ?? '',
        email: app.contact?.email ?? '',
      };
    });

    const totalBudget = Number(summary.totalBudget);
    const remainingBudget = totalBudget - allocatedAmount;

    return {
      success: true,
      data: {
        roundId: round.id,
        roundName: round.name,
        roundStatus: round.status,
        totalBudget,
        maxRecipients: summary.maxRecipients ?? null,
        allocatedAmount,
        remainingBudget,
        recipientsCount,
        status: summary.status,
        statusChangedAt: summary.statusChangedAt?.toISOString() ?? null,
        amountOptions: (round.amountOptions ?? []).map((opt) => ({
          id: opt.id,
          amount: Number(opt.amount),
          sortOrder: opt.sortOrder,
        })),
        allocations: applicantItems,
      },
    };
  }

  async updateAllocationAmountOptions(
    roundId: number,
    dto: UpdateAllocationOptionsDto,
    actorId?: number,
  ) {
    const round = await this.prisma.scholarshipRound.findUnique({
      where: { id: roundId },
      include: {
        amountOptions: {
          orderBy: { sortOrder: 'asc' },
        },
        allocation: {
          select: {
            totalBudget: true,
            maxRecipients: true,
          },
        },
        evaluators: {
          orderBy: { evaluatorId: 'asc' },
          select: {
            evaluator: {
              select: {
                id: true,
                name: true,
                email: true,
                isActive: true,
              },
            },
          },
        },
      },
    });

    if (!round) {
      throw new NotFoundException({
        errorCode: 'NOT_FOUND',
        message: `ไม่พบรอบทุนการศึกษารหัส ${roundId}`,
      });
    }

    const normalized = this.normalizeAndValidateAmountOptions(dto.options);
    const oldAmounts = (round.amountOptions ?? []).map((o) => Number(o.amount));
    const newAmounts = normalized.map((o) => o.amount);

    await this.prisma.$transaction(async (tx) => {
      await tx.allocationAmountOption.deleteMany({
        where: { roundId },
      });
      await tx.allocationAmountOption.createMany({
        data: normalized.map((opt) => ({
          roundId,
          amount: new Prisma.Decimal(opt.amount),
          sortOrder: opt.sortOrder,
        })),
      });

      await tx.auditLog.create({
        data: {
          actorId: actorId ?? null,
          action: AuditAction.ALLOCATION_OPTIONS_UPDATE,
          entityType: 'ScholarshipRound',
          entityId: String(roundId),
          roundId,
          oldValue: { amountOptions: oldAmounts },
          newValue: { amountOptions: newAmounts },
        },
      });
    });

    return this.getAllocationSummary(roundId);
  }

  async setRoundBudget(roundId: number, dto: SetBudgetDto, actorId?: number) {
    return this.updateRoundQuota(
      roundId,
      {
        totalBudget: dto.totalBudget,
        ...(dto.maxRecipients !== undefined
          ? { maxRecipients: dto.maxRecipients }
          : {}),
      },
      actorId,
    );
  }

  async updateRoundQuota(
    roundId: number,
    dto: UpdateRoundQuotaDto,
    actorId?: number,
  ) {
    if (dto.totalBudget !== undefined && dto.totalBudget <= 0) {
      throw new BusinessException({
        errorCode: 'INVALID_BUDGET',
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'งบประมาณต้องมากกว่า 0',
      });
    }
    if (dto.maxRecipients !== undefined && dto.maxRecipients < 1) {
      throw new BusinessException({
        errorCode: 'INVALID_MAX_RECIPIENTS',
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'จำนวนทุนที่ให้ได้ต้องอย่างน้อย 1 ทุน',
      });
    }

    const round = await this.prisma.scholarshipRound.findUnique({
      where: { id: roundId },
      include: {
        allocation: {
          include: {
            allocations: true,
          },
        },
        amountOptions: true,
      },
    });

    if (!round) {
      throw new NotFoundException({
        errorCode: 'NOT_FOUND',
        message: `ไม่พบรอบทุนการศึกษารหัส ${roundId}`,
      });
    }

    if (round.allocation?.status === AllocationStatus.FINALIZED) {
      throw new BusinessException({
        errorCode: 'ALLOCATION_FINALIZED',
        statusCode: HttpStatus.CONFLICT,
        message: 'ไม่สามารถแก้ไขงบประมาณของรอบที่ยืนยันผลขั้นสุดท้ายแล้ว',
      });
    }

    const existingAllocRows = round.allocation?.allocations ?? [];
    let dbAllocatedAmount = 0;
    let dbAwardedCount = 0;
    for (const row of existingAllocRows) {
      if (row.isAwarded) {
        dbAllocatedAmount += Number(row.amount);
        dbAwardedCount++;
      }
    }

    if (dto.totalBudget !== undefined && dto.totalBudget < dbAllocatedAmount) {
      throw new BusinessException({
        errorCode: 'BUDGET_BELOW_ALLOCATED',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: `งบประมาณรวม (${dto.totalBudget.toLocaleString()} บาท) ต้องไม่น้อยกว่ายอดเงินที่จัดสรรไปแล้ว (${dbAllocatedAmount.toLocaleString()} บาท)`,
      });
    }

    if (dto.maxRecipients !== undefined && dto.maxRecipients < dbAwardedCount) {
      throw new BusinessException({
        errorCode: 'MAX_RECIPIENTS_BELOW_ALLOCATED',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: `จำนวนทุนสูงสุด (${dto.maxRecipients} ทุน) ต้องไม่น้อยกว่าจำนวนผู้ที่ได้รับทุนไปแล้ว (${dbAwardedCount} คน)`,
      });
    }

    const isNew = !round.allocation;
    const oldBudget = round.allocation
      ? Number(round.allocation.totalBudget)
      : 0;
    const oldMaxRecipients = round.allocation?.maxRecipients ?? null;

    const nextBudget =
      dto.totalBudget !== undefined ? dto.totalBudget : oldBudget;
    const nextMaxRecipients =
      dto.maxRecipients !== undefined ? dto.maxRecipients : oldMaxRecipients;

    if (nextBudget !== oldBudget && dbAllocatedAmount > 0) {
      throw new BusinessException({
        errorCode: 'BUDGET_ALREADY_ALLOCATED',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: 'ไม่สามารถแก้ไขงบประมาณได้เมื่อมีการจัดสรรเงินทุนแล้ว',
        params: { allocatedAmount: dbAllocatedAmount },
      });
    }

    await this.prisma.allocationSummary.upsert({
      where: { roundId },
      create: {
        roundId,
        totalBudget: new Prisma.Decimal(nextBudget),
        maxRecipients: nextMaxRecipients,
        status: AllocationStatus.EDITING,
        statusChangedById: actorId ?? null,
      },
      update: {
        ...(dto.totalBudget !== undefined
          ? { totalBudget: new Prisma.Decimal(dto.totalBudget) }
          : {}),
        ...(dto.maxRecipients !== undefined
          ? { maxRecipients: dto.maxRecipients }
          : {}),
        statusChangedById: actorId ?? null,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: actorId ?? null,
        action: isNew ? AuditAction.BUDGET_SET : AuditAction.BUDGET_UPDATE,
        entityType: 'AllocationSummary',
        entityId: String(roundId),
        roundId,
        oldValue: { totalBudget: oldBudget, maxRecipients: oldMaxRecipients },
        newValue: { totalBudget: nextBudget, maxRecipients: nextMaxRecipients },
      },
    });

    return this.getAllocationSummary(roundId);
  }

  async saveAllocations(
    roundId: number,
    dto: SaveAllocationsDto,
    actorId?: number,
  ) {
    const round = await this.prisma.scholarshipRound.findUnique({
      where: { id: roundId },
      include: {
        allocation: true,
        amountOptions: true,
      },
    });

    if (!round) {
      throw new NotFoundException({
        errorCode: 'NOT_FOUND',
        message: `ไม่พบรอบทุนการศึกษารหัส ${roundId}`,
      });
    }

    if (!round.allocation || Number(round.allocation.totalBudget) <= 0) {
      throw new BusinessException({
        errorCode: 'INVALID_BUDGET',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: 'ต้องกำหนดงบประมาณรวมมากกว่า 0 บาทก่อนจัดสรรทุน',
      });
    }

    const summary = round.allocation;

    if (summary.status === AllocationStatus.FINALIZED) {
      throw new BusinessException({
        errorCode: 'ALLOCATION_FINALIZED',
        statusCode: HttpStatus.CONFLICT,
        message: 'ไม่สามารถแก้ไขผลการจัดสรรของรอบที่ยืนยันผลขั้นสุดท้ายแล้ว',
      });
    }

    // Validate amounts
    const allowedAmounts = new Set(
      (round.amountOptions ?? []).map((opt) =>
        Number(Number(opt.amount).toFixed(2)),
      ),
    );

    for (const item of dto.allocations) {
      if (item.amount < 0) {
        throw new BusinessException({
          errorCode: 'INVALID_AMOUNT',
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'จำนวนเงินจัดสรรต้องไม่ติดลบ',
        });
      }
      if (item.isAwarded) {
        if (item.amount <= 0) {
          throw new BusinessException({
            errorCode: 'AMOUNT_REQUIRED',
            statusCode: HttpStatus.BAD_REQUEST,
            message: 'กรุณาเลือกจำนวนเงินสำหรับผู้สมัครที่ได้รับทุน',
          });
        }
        if (
          allowedAmounts.size > 0 &&
          !allowedAmounts.has(Number(Number(item.amount).toFixed(2)))
        ) {
          throw new BusinessException({
            errorCode: 'INVALID_ALLOCATION_AMOUNT',
            statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
            message: `จำนวนเงิน ${item.amount.toLocaleString()} บาท ไม่อยู่ในตัวเลือกที่กำหนดไว้สำหรับรอบทุนนี้`,
          });
        }
      }
    }

    const roundApplicants = await this.prisma.applicant.findMany({
      where: { roundId },
      select: {
        id: true,
        evaluations: {
          where: { status: EvaluationStatus.SUBMITTED },
          select: { status: true, totalScore: true },
        },
      },
    });
    const applicantScores = new Map(
      roundApplicants.map((applicant) => [
        applicant.id,
        calculateFinalScore(applicant.evaluations).average,
      ]),
    );
    const applicantIds = dto.allocations.map((item) => item.applicantId);
    if (
      new Set(applicantIds).size !== applicantIds.length ||
      applicantIds.some((applicantId) => !applicantScores.has(applicantId))
    ) {
      throw new BusinessException({
        errorCode: 'INVALID_APPLICANT',
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'มีผู้สมัครบางรายไม่ได้อยู่ในรอบทุนนี้',
      });
    }

    const currentTotalBudget = Number(summary.totalBudget);

    // คำนวณยอดจัดสรรรวมจริง โดยนำข้อมูลเดิมใน DB มารวมกับ payload ใหม่
    const existingAllocations = this.prisma.allocation?.findMany
      ? await this.prisma.allocation.findMany({
          where: { summaryId: summary.id },
        })
      : [];
    const amountMap = new Map<number, { isAwarded: boolean; amount: number }>();
    for (const alloc of existingAllocations) {
      amountMap.set(alloc.applicantId, {
        isAwarded: alloc.isAwarded,
        amount: Number(alloc.amount),
      });
    }
    for (const item of dto.allocations) {
      amountMap.set(item.applicantId, {
        isAwarded: item.isAwarded,
        amount: item.isAwarded ? item.amount : 0,
      });
    }
    let totalAllocated = 0;
    let totalAwardedCount = 0;
    for (const val of amountMap.values()) {
      if (val.isAwarded) {
        totalAllocated += val.amount;
        totalAwardedCount++;
      }
    }

    for (const [applicantId, allocation] of amountMap) {
      if (allocation.isAwarded && applicantScores.get(applicantId) === 0) {
        throw new BusinessException({
          errorCode: 'APPLICANT_NOT_ELIGIBLE_FOR_ALLOCATION',
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
          message:
            'ผู้สมัครที่ไม่มีผลประเมิน Submitted หรือมีคะแนนสุดท้ายเป็น 0 ไม่สามารถได้รับทุนได้',
          params: { applicantId },
        });
      }
    }

    if (
      summary.maxRecipients !== null &&
      summary.maxRecipients !== undefined &&
      totalAwardedCount > summary.maxRecipients
    ) {
      throw new BusinessException({
        errorCode: 'MAX_RECIPIENTS_EXCEEDED',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: `จำนวนผู้ได้รับทุน (${totalAwardedCount} คน) เกินจำนวนทุนที่กำหนดไว้ (${summary.maxRecipients} ทุน)`,
      });
    }

    if (currentTotalBudget > 0 && totalAllocated > currentTotalBudget) {
      throw new BusinessException({
        errorCode: 'BUDGET_EXCEEDED',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: `ยอดเงินที่จัดสรร (${totalAllocated.toLocaleString()} บาท) เกินเพดานงบประมาณ (${currentTotalBudget.toLocaleString()} บาท)`,
      });
    }

    await this.prisma.$transaction(async (tx) => {
      for (const item of dto.allocations) {
        const cleanAmount = item.isAwarded ? item.amount : 0;
        await tx.allocation.upsert({
          where: { applicantId: item.applicantId },
          create: {
            summaryId: summary.id,
            applicantId: item.applicantId,
            isAwarded: item.isAwarded,
            amount: new Prisma.Decimal(cleanAmount),
          },
          update: {
            isAwarded: item.isAwarded,
            amount: new Prisma.Decimal(cleanAmount),
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: actorId ?? null,
          action: AuditAction.ALLOCATION_UPDATE,
          entityType: 'AllocationSummary',
          entityId: String(roundId),
          roundId,
          detail: {
            itemsCount: dto.allocations.length,
            awardedCount: dto.allocations.filter((it) => it.isAwarded).length,
            totalAllocated,
          },
        },
      });
    });

    return this.getAllocationSummary(roundId);
  }

  async finalizeAllocation(roundId: number, actorId?: number) {
    const summary = await this.prisma.allocationSummary.findUnique({
      where: { roundId },
      include: { allocations: true },
    });

    if (!summary) {
      throw new NotFoundException({
        errorCode: 'NOT_FOUND',
        message: 'ไม่พบข้อมูลการจัดสรรของรอบทุนนี้',
      });
    }

    const existingRows = summary.allocations ?? [];
    let totalAllocated = 0;
    let totalAwardedCount = 0;
    for (const row of existingRows) {
      if (row.isAwarded) {
        totalAllocated += Number(row.amount);
        totalAwardedCount++;
      }
    }

    const totalBudget = Number(summary.totalBudget);
    if (totalBudget > 0 && totalAllocated > totalBudget) {
      throw new BusinessException({
        errorCode: 'BUDGET_EXCEEDED',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: `ยอดเงินที่จัดสรร (${totalAllocated.toLocaleString()} บาท) เกินเพดานงบประมาณ (${totalBudget.toLocaleString()} บาท)`,
      });
    }

    if (
      summary.maxRecipients !== null &&
      summary.maxRecipients !== undefined &&
      totalAwardedCount > summary.maxRecipients
    ) {
      throw new BusinessException({
        errorCode: 'MAX_RECIPIENTS_EXCEEDED',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: `จำนวนผู้ได้รับทุน (${totalAwardedCount} คน) เกินจำนวนทุนที่กำหนดไว้ (${summary.maxRecipients} ทุน)`,
      });
    }

    const now = new Date();
    await this.prisma.allocationSummary.update({
      where: { roundId },
      data: {
        status: AllocationStatus.FINALIZED,
        statusChangedById: actorId ?? null,
        statusChangedAt: now,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: actorId ?? null,
        action: AuditAction.ALLOCATION_STATUS_CHANGE,
        entityType: 'AllocationSummary',
        entityId: String(roundId),
        roundId,
        oldValue: { status: summary.status },
        newValue: { status: AllocationStatus.FINALIZED, statusChangedAt: now },
      },
    });

    return this.getAllocationSummary(roundId);
  }

  async reopenAllocation(roundId: number, actorId?: number) {
    const summary = await this.prisma.allocationSummary.findUnique({
      where: { roundId },
    });

    if (!summary) {
      throw new NotFoundException({
        errorCode: 'NOT_FOUND',
        message: 'ไม่พบข้อมูลการจัดสรรของรอบทุนนี้',
      });
    }

    const now = new Date();
    await this.prisma.allocationSummary.update({
      where: { roundId },
      data: {
        status: AllocationStatus.EDITING,
        statusChangedById: actorId ?? null,
        statusChangedAt: now,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: actorId ?? null,
        action: AuditAction.ALLOCATION_STATUS_CHANGE,
        entityType: 'AllocationSummary',
        entityId: String(roundId),
        roundId,
        oldValue: { status: summary.status },
        newValue: { status: AllocationStatus.EDITING, statusChangedAt: now },
      },
    });

    return this.getAllocationSummary(roundId);
  }

  async deleteDraftRound(id: number, actorId?: number) {
    const round = await this.prisma.scholarshipRound.findUnique({
      where: { id },
      include: {
        _count: { select: { applicants: true } },
      },
    });

    if (!round) {
      throw new NotFoundException({
        errorCode: 'NOT_FOUND',
        message: `ไม่พบรอบทุนการศึกษารหัส ${id}`,
      });
    }

    if (round.status !== RoundStatus.DRAFT) {
      throw new BusinessException({
        errorCode: 'CANNOT_DELETE_ACTIVE_ROUND',
        statusCode: HttpStatus.CONFLICT,
        message:
          'สามารถลบได้เฉพาะรอบทุนในสถานะแบบร่าง (Draft) เท่านั้น ไม่สามารถลบรอบที่เปิดหรือปิดไปแล้ว (BR-RND-06)',
        params: { status: round.status },
      });
    }

    const applicantCount = round._count.applicants;

    let validActorId: number | null = null;
    if (actorId) {
      const actorExists = await this.prisma.user.findUnique({
        where: { id: actorId },
        select: { id: true },
      });
      if (actorExists) {
        validActorId = actorExists.id;
      }
    }

    await this.prisma.$transaction(async (tx) => {
      // 1. Delete evaluations and evaluation items linked to applicants in this round
      await tx.evaluationItem.deleteMany({
        where: {
          evaluation: {
            applicant: { roundId: id },
          },
        },
      });
      await tx.evaluation.deleteMany({
        where: {
          applicant: { roundId: id },
        },
      });

      // 2. Delete allocations and allocation summary
      await tx.allocation.deleteMany({
        where: {
          OR: [{ summary: { roundId: id } }, { applicant: { roundId: id } }],
        },
      });
      await tx.allocationSummary.deleteMany({
        where: { roundId: id },
      });

      // 3. Delete contacts and supporting info explicitly
      await tx.applicantContact.deleteMany({
        where: {
          applicant: { roundId: id },
        },
      });
      await tx.applicantSupportingInfo.deleteMany({
        where: {
          applicant: { roundId: id },
        },
      });

      // 4. Delete applicants
      await tx.applicant.deleteMany({
        where: { roundId: id },
      });

      // 5. Delete import batches
      await tx.importBatch.deleteMany({
        where: { roundId: id },
      });

      // 6. Delete the round itself
      await tx.scholarshipRound.delete({
        where: { id },
      });

      // 7. Log audit trail
      await tx.auditLog.create({
        data: {
          actorId: validActorId,
          action: AuditAction.ROUND_STATUS_CHANGE,
          entityType: 'ScholarshipRound',
          entityId: String(id),
          roundId: id,
          oldValue: {
            name: round.name,
            academicYear: round.academicYear,
            semester: round.semester,
            status: round.status,
          },
          detail: {
            action: 'DELETE_DRAFT_ROUND',
            applicantCount,
          },
        },
      });
    });

    return {
      success: true,
      message: 'ลบรอบทุนการศึกษาแบบร่างสำเร็จเรียบร้อย',
    };
  }
}
