import { HttpStatus, Injectable } from '@nestjs/common';
import {
  AuditAction,
  EvaluationStatus,
  RoundStatus,
  SubCriteriaType,
  User,
} from '@prisma/client';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import {
  EvaluationItemScoreDto,
  SaveMyEvaluationDto,
} from './dto/save-my-evaluation.dto';
import {
  EmbeddedSubCriteria,
  MyEvaluationItemView,
  MyEvaluationView,
} from './evaluation-read.service';
import { sumScoredTotal } from './score-total';

/** เกณฑ์ย่อยของรอบที่โหลดมาเพื่อใช้ตรวจ body และสร้าง response */
interface SubCriteriaOptionRow {
  id: number;
  label: string;
  score: number;
  sortOrder: number;
}

/** เกณฑ์ย่อยของรอบที่โหลดมาเพื่อใช้ตรวจ body และสร้าง response */
interface SubCriteriaRow {
  id: number;
  title: string;
  type: SubCriteriaType;
  maxScore: number | null;
  allowComment: boolean;
  sortOrder: number;
  /** ตัวเลือกคะแนน (feature 1) — [] เมื่อไม่มีตัวเลือก */
  options: SubCriteriaOptionRow[];
}

/** ค่าที่บันทึกไว้แล้วใน evaluation_items */
interface StoredItemRow {
  subCriteriaId: number;
  score: number | null;
  comment: string | null;
  textValue: string | null;
  optionId: number | null;
}

/**
 * ค่าคะแนน/ตัวเลือกที่ server จะบันทึกของเกณฑ์ย่อยที่มีตัวเลือก (feature 1)
 * - score คือค่าที่ client ส่งมา (authoritative) หรือค่าที่ derive จาก option
 *   เมื่อ client ส่งมาเฉพาะ optionId
 * - optionId = id ของ option เมื่อคะแนนตรงกับ option นั้นเท่านั้น ไม่งั้น null
 */
interface DerivedOptionValue {
  score: number | null;
  optionId: number | null;
}

/** แถว evaluations ที่ใช้สร้าง response */
interface EvaluationRow {
  id: number;
  status: EvaluationStatus;
  totalScore: number | null;
  submittedAt: Date | null;
  updatedAt: Date;
}

/** ฟิลด์ที่อ่านจาก evaluations ทุกครั้ง (ใช้ร่วมกันทุก query) */
const EVALUATION_SELECT = {
  id: true,
  status: true,
  totalScore: true,
  submittedAt: true,
  updatedAt: true,
} as const;

/** select เกณฑ์ย่อยเรียงตาม sortOrder เหมือนกับ API อ่านอย่างเดียว */
const SUB_CRITERIA_ORDER_BY = [
  { sortOrder: 'asc' as const },
  { id: 'asc' as const },
];

/** ค่า comment/textValue ว่างเปล่า = ไม่มีค่า (null) เพื่อให้เทียบกับ DB ได้คงที่ */
function normalizeText(value: string | null | undefined): string | null {
  return value === undefined || value === '' ? null : value;
}

/**
 * Service ฝั่งเขียนของหน้าประเมิน: บันทึก Draft (PUT) และ Submit (POST)
 *
 * หลักการสำคัญ:
 * - ทั้ง save และ submit ทำใน transaction เดียว (all-or-nothing) [FR-EVL-04]
 * - ทุก query ใส่ evaluatorId ของผู้เรียกใน WHERE เสมอ ไม่มีทางอ่าน/คืนข้อมูลของ
 *   ผู้ประเมินคนอื่น [FR-SCR-02] [BR-SCR-01] (peer-blind)
 * - ลำดับตรวจตาม REST API spec Module 6: 404 (IDOR) -> รอบ -> สถานะ -> ตรวจค่า
 * - ใช้ AppException + envelope ของ common/ ตามเดิม ไม่สร้างของใหม่
 */
@Injectable()
export class EvaluationWriteService {
  constructor(private readonly prismaService: PrismaService) {}

  /**
   * PUT /applicants/:applicantId/my-evaluation — Auto-save / Upsert Draft [FR-EVL-04]
   *
   * ลำดับตรวจ (ตาม spec Module 6):
   *  1. ผู้สมัครไม่มี หรือ รอบ DRAFT            -> 404 NOT_FOUND (IDOR)
   *  2. รอบ CLOSED: มีแถวเดิม -> 409 ROUND_CLOSED / ไม่มี -> 404 (MSG-19)
   *  3. เคย SUBMITTED แล้ว                      -> 409 ALREADY_EVALUATED (MSG-17)
   *  4. บัญชีหมดอายุ + ยังไม่มีแถว -> 422 EVALUATOR_EXPIRED_NEW_APPLICANT (MSG-18)
   *  5. ตรวจค่า items (400 / 422 SCORE_OUT_OF_RANGE MSG-15)
   *  6. payload เท่ากับ DB ทุกฟิลด์ -> ไม่เขียน ไม่ขยับ updatedAt (no-op ตาม spec)
   */
  async saveMyEvaluation(
    applicantId: number,
    evaluatorUser: User,
    dto: SaveMyEvaluationDto,
  ): Promise<MyEvaluationView> {
    // 1) ผู้สมัคร + สถานะรอบ + เกณฑ์ย่อยของรอบ ใน query เดียว
    const applicant = await this.prismaService.applicant.findUnique({
      where: { id: applicantId },
      select: {
        id: true,
        roundId: true,
        round: {
          select: {
            status: true,
            criteria: {
              select: {
                subCriteria: {
                  orderBy: SUB_CRITERIA_ORDER_BY,
                  select: {
                    id: true,
                    title: true,
                    type: true,
                    maxScore: true,
                    allowComment: true,
                    sortOrder: true,
                    // ตัวเลือกคะแนน (feature 1) — nested select ไม่มี N+1
                    options: {
                      orderBy: { sortOrder: 'asc' },
                      select: {
                        id: true,
                        label: true,
                        score: true,
                        sortOrder: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    // ไม่พบผู้สมัคร หรือรอบยังเป็น DRAFT -> 404 แบบเดียวกันทุกกรณี (กัน IDOR)
    if (applicant === null || applicant.round.status === RoundStatus.DRAFT) {
      throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
    }
    const assigned = await this.prismaService.roundEvaluator.findUnique({
      where: {
        roundId_evaluatorId: {
          roundId: applicant.roundId,
          evaluatorId: evaluatorUser.id,
        },
      },
      select: { id: true },
    });
    if (assigned === null) {
      throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
    }
    const roundStatus = applicant.round.status;
    const subCriteriaList: SubCriteriaRow[] =
      applicant.round.criteria === null
        ? []
        : applicant.round.criteria.subCriteria;

    // 2) ผลประเมินของ "ตัวเอง" เท่านั้น: ใส่ evaluatorId ของผู้เรียกใน WHERE
    //    จึงไม่มีทางเห็นข้อมูลของผู้ประเมินคนอื่น [BR-SCR-01]
    const existing = await this.prismaService.evaluation.findUnique({
      where: {
        evaluatorId_applicantId: {
          evaluatorId: evaluatorUser.id,
          applicantId: applicantId,
        },
      },
      select: {
        ...EVALUATION_SELECT,
        items: {
          select: {
            subCriteriaId: true,
            score: true,
            comment: true,
            textValue: true,
            optionId: true,
          },
        },
      },
    });

    // 3) รอบปิด: เกณฑ์ของ spec — มี Draft เดิม -> 409 ROUND_CLOSED (MSG-19) [BR-EVL-12]
    //    ไม่มีแถวเลย -> 404 (ตอบเหมือนไม่พบ ไม่ยืนยันว่ามีผู้สมัคร)
    if (roundStatus === RoundStatus.CLOSED) {
      if (existing !== null) {
        throw new AppException('ROUND_CLOSED', HttpStatus.CONFLICT);
      }
      throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
    }

    // 4) Submit แล้ว -> ห้ามแก้ทั้ง save และ submit (MSG-17) [BR-EVL-02] [BR-EVL-09]
    if (existing !== null && existing.status === EvaluationStatus.SUBMITTED) {
      throw new AppException('ALREADY_EVALUATED', HttpStatus.CONFLICT);
    }

    // 5) บัญชีหมดอายุแต่ยังเปิดใช้งาน: เริ่มประเมินผู้สมัครใหม่ไม่ได้
    //    แต่แก้ Draft เดิมต่อได้ตาม BR-USR-11 (MSG-18)
    if (existing === null && this.isAccountExpired(evaluatorUser)) {
      throw new AppException(
        'EVALUATOR_EXPIRED_NEW_APPLICANT',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    // 6) ตรวจค่า items ทุกข้อก่อนเขียนอะไรทั้งนั้น (all-or-nothing)
    //    คืนค่าที่ derive จาก option (feature 1) ไว้ใช้ตอนเขียน/ตอบกลับ
    const derivedOptions = this.validateItems(dto.items, subCriteriaList);

    // 7) No-op: payload ตรงกับ DB ทุกฟิลด์ -> ตอบ 200 โดยไม่เขียน DB
    //    และไม่ขยับ updatedAt (ตาม spec Module 6; ตรงกับ BR-EVL-06 ที่เรียกซ้ำได้)
    if (
      existing !== null &&
      !this.hasChanges(existing.items, dto.items, derivedOptions)
    ) {
      return this.buildView(
        applicantId,
        existing,
        subCriteriaList,
        this.mergeItems(
          subCriteriaList,
          existing.items,
          dto.items,
          derivedOptions,
        ),
        roundStatus,
        evaluatorUser,
      );
    }

    // 8) บันทึกทั้ง evaluation และ items ใน transaction เดียว [FR-EVL-04]
    const evaluation = await this.prismaService.$transaction(async (tx) => {
      // สร้าง Draft ครั้งแรก หรืออัปเดตแถวเดิม (upsert) พร้อมขยับ updatedAt
      // [FR-EVL-04] [FR-EVL-08] [BR-EVL-06]
      const evaluationRow =
        existing === null
          ? await tx.evaluation.create({
              data: {
                applicantId: applicantId,
                evaluatorId: evaluatorUser.id,
                status: EvaluationStatus.DRAFT,
              },
              select: EVALUATION_SELECT,
            })
          : await tx.evaluation.update({
              where: { id: existing.id },
              data: { updatedAt: new Date() },
              select: EVALUATION_SELECT,
            });

      for (const item of dto.items) {
        const updateData: {
          score?: number | null;
          comment?: string | null;
          textValue?: string | null;
          optionId?: number | null;
        } = {};
        // เกณฑ์ย่อยที่มีตัวเลือก: ใช้ score ที่ client ส่ง (หรือค่าที่ derive จาก optionId)
        // พร้อม optionId ที่ตรงกับคะแนนเท่านั้น [BR-EVL-03]
        const derived = derivedOptions.get(item.subCriteriaId);
        if (derived !== undefined) {
          updateData.score = derived.score;
          updateData.optionId = derived.optionId;
        } else if (item.score !== undefined) {
          // ฟิลด์ที่ "ไม่ได้ส่ง" (undefined) ห้ามแตะ ส่วน null = ล้างค่า
          updateData.score = item.score ?? null; // null ไม่ใช่ 0 [BR-EVL-07]
        }
        if (item.comment !== undefined) {
          updateData.comment = normalizeText(item.comment);
        }
        if (item.textValue !== undefined) {
          updateData.textValue = normalizeText(item.textValue);
        }
        // ข้อที่ส่งมาเฉพาะ subCriteriaId (ไม่มีฟิลด์อะไรเลย) ไม่ต้องเขียน
        if (Object.keys(updateData).length === 0) {
          continue;
        }
        // upsert = เรียกซ้ำกี่ครั้งก็ได้ ไม่สร้างแถวซ้ำ (unique evaluationId+subCriteriaId)
        await tx.evaluationItem.upsert({
          where: {
            evaluationId_subCriteriaId: {
              evaluationId: evaluationRow.id,
              subCriteriaId: item.subCriteriaId,
            },
          },
          create: {
            evaluationId: evaluationRow.id,
            subCriteriaId: item.subCriteriaId,
            score: updateData.score ?? null,
            comment: updateData.comment ?? null,
            textValue: updateData.textValue ?? null,
            optionId: updateData.optionId ?? null,
          },
          update: updateData,
        });
      }
      return evaluationRow;
    });

    // 9) สร้าง response รูปเดียวกับ GET my-evaluation โดยไม่ต้อง query ซ้ำ
    const storedItems: StoredItemRow[] =
      existing === null ? [] : existing.items;
    return this.buildView(
      applicantId,
      evaluation,
      subCriteriaList,
      this.mergeItems(subCriteriaList, storedItems, dto.items, derivedOptions),
      roundStatus,
      evaluatorUser,
    );
  }

  /**
   * POST /applicants/:applicantId/my-evaluation/submit [FR-EVL-11] [FR-EVL-13] [FR-EVL-15]
   *
   * ทำใน transaction เดียวพร้อม lock แถวรอบแบบ FOR SHARE (ตาม spec):
   *  1. ผู้สมัครไม่มี / รอบ DRAFT                     -> 404 (IDOR)
   *  2. lock แถวรอบ แล้วอ่านสถานะใหม่
   *  3. รอบไม่ใช่ OPEN: CLOSED + มีแถว -> 409 ROUND_CLOSED / อื่นๆ -> 404 (MSG-19)
   *  4. ยังไม่เคยมีแถว                              -> 404
   *  5. เคย SUBMITTED แล้ว                          -> 409 ALREADY_EVALUATED (MSG-17)
   *  6. กรอก SCORED ไม่ครบ                           -> 422 SCORES_INCOMPLETE (MSG-16)
   *  7. ตั้ง SUBMITTED + totalScore + submittedAt + AuditLog ใน tx เดียวกัน
   */
  async submitMyEvaluation(
    applicantId: number,
    evaluatorUser: User,
  ): Promise<MyEvaluationView> {
    return this.prismaService.$transaction(async (tx) => {
      // 1) ต้องรู้ roundId ก่อนเพื่อจะ lock — ผู้สมัคร/รอบ DRAFT -> 404
      const applicant = await tx.applicant.findUnique({
        where: { id: applicantId },
        select: { id: true, roundId: true },
      });
      if (applicant === null) {
        throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
      }

      const assigned = await tx.roundEvaluator.findUnique({
        where: {
          roundId_evaluatorId: {
            roundId: applicant.roundId,
            evaluatorId: evaluatorUser.id,
          },
        },
        select: { id: true },
      });
      if (assigned === null) {
        throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
      }

      // 2) Lock แถวรอบทุนแบบ pessimistic (FOR SHARE) ก่อนตรวจสถานะ
      //    กันไม่ให้ Admin ปิดรอบพร้อมกับที่เรากด Submit (ตาม spec Module 6)
      await tx.$queryRaw`SELECT id FROM scholarship_rounds WHERE id = ${applicant.roundId} FOR SHARE`;

      // 3) อ่านสถานะรอบ + เกณฑ์ย่อยใหม่หลังได้ lock แล้ว (ค่าล่าสุดจริง)
      const round = await tx.scholarshipRound.findUnique({
        where: { id: applicant.roundId },
        select: {
          status: true,
          criteria: {
            select: {
              subCriteria: {
                orderBy: SUB_CRITERIA_ORDER_BY,
                select: {
                  id: true,
                  title: true,
                  type: true,
                  maxScore: true,
                  allowComment: true,
                  sortOrder: true,
                  // ตัวเลือกคะแนน (feature 1) — nested select ไม่มี N+1
                  options: {
                    orderBy: { sortOrder: 'asc' },
                    select: {
                      id: true,
                      label: true,
                      score: true,
                      sortOrder: true,
                    },
                  },
                },
              },
            },
          },
        },
      });
      const roundStatus = round === null ? RoundStatus.DRAFT : round.status;
      const subCriteriaList: SubCriteriaRow[] =
        round === null || round.criteria === null
          ? []
          : round.criteria.subCriteria;

      // 4) ผลของ "ตัวเอง" เท่านั้น (peer-blind) [BR-SCR-01]
      const evaluation = await tx.evaluation.findUnique({
        where: {
          evaluatorId_applicantId: {
            evaluatorId: evaluatorUser.id,
            applicantId: applicantId,
          },
        },
        select: {
          ...EVALUATION_SELECT,
          items: {
            select: {
              subCriteriaId: true,
              score: true,
              comment: true,
              textValue: true,
              optionId: true,
            },
          },
        },
      });

      // 5) รอบไม่ใช่ OPEN (ตรวจก่อนสถานะผลประเมิน ตาม spec):
      //    CLOSED + มี Draft เดิม -> 409 ROUND_CLOSED (MSG-19) [BR-EVL-12] [BR-RND-13]
      //    ไม่มีแถว / รอบ DRAFT -> 404 (ตอบเหมือนไม่พบ กัน IDOR)
      if (roundStatus !== RoundStatus.OPEN) {
        if (roundStatus === RoundStatus.CLOSED && evaluation !== null) {
          throw new AppException('ROUND_CLOSED', HttpStatus.CONFLICT);
        }
        throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
      }

      // ยังไม่เคยเริ่มประเมิน -> ไม่มีอะไรให้ส่ง ตอบ 404 เหมือนไม่พบ
      if (evaluation === null) {
        throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
      }

      // 6) เคย Submit แล้ว -> ห้ามซ้ำ (MSG-17) [BR-EVL-02]
      if (evaluation.status === EvaluationStatus.SUBMITTED) {
        throw new AppException('ALREADY_EVALUATED', HttpStatus.CONFLICT);
      }

      // 7) ต้องกรอกคะแนนครบทุกข้อ SCORED เท่านั้น Comment/TEXT ไม่บังคับ
      //    ขาดแม้แต่ข้อเดียว -> 422 SCORES_INCOMPLETE พร้อมรายชื่อหัวข้อ (MSG-16) [BR-EVL-11]
      const storedById = new Map(
        evaluation.items.map((item) => [item.subCriteriaId, item]),
      );
      const missingTitles: string[] = [];
      for (const subCriteria of subCriteriaList) {
        if (subCriteria.type !== SubCriteriaType.SCORED) {
          continue;
        }
        const stored = storedById.get(subCriteria.id);
        if (stored === undefined || stored.score === null) {
          missingTitles.push(subCriteria.title);
        }
      }
      if (missingTitles.length > 0) {
        throw new AppException(
          'SCORES_INCOMPLETE',
          HttpStatus.UNPROCESSABLE_ENTITY,
          { items: missingTitles },
        );
      }

      // คะแนนรวม = ผลรวมเฉพาะ SCORED เท่านั้น (TEXT ไม่นับ) [FR-SCR-02] [BR-SCR-02]
      const totalScore = sumScoredTotal(
        subCriteriaList.map((subCriteria) => ({
          type: subCriteria.type,
          score: storedById.get(subCriteria.id)?.score ?? null,
        })),
      );

      // 8) ล็อกผลถาวร + Audit Log ใน transaction เดียวกัน [FR-EVL-13] [BR-EVL-12]
      const updated = await tx.evaluation.update({
        where: { id: evaluation.id },
        data: {
          status: EvaluationStatus.SUBMITTED,
          totalScore: totalScore,
          submittedAt: new Date(),
        },
        select: EVALUATION_SELECT,
      });

      // [FR-EVL-15] [BR-PDP-01] บันทึก Audit Log เมื่อ Submit เท่านั้น
      await tx.auditLog.create({
        data: {
          actorId: evaluatorUser.id,
          action: AuditAction.EVALUATION_SUBMIT,
          entityType: 'Evaluation',
          entityId: String(evaluation.id),
          roundId: applicant.roundId,
          // BR-PDP-02: บันทึกค่าเดิม/ค่าใหม่ของการเปลี่ยนสถานะ
          oldValue: { status: EvaluationStatus.DRAFT },
          newValue: { status: EvaluationStatus.SUBMITTED, totalScore },
        },
      });

      return this.buildView(
        applicantId,
        updated,
        subCriteriaList,
        evaluation.items,
        RoundStatus.OPEN,
        evaluatorUser,
      );
    });
  }

  /**
   * PATCH /applicants/:applicantId/my-evaluation — แก้ไขผลที่ Submitted แล้ว (Step 10.4)
   *
   * ⚠️ Spec deviation: FR-EVL-12 / BR-EVL-09 / BR-EVL-14 (ฝั่ง Evaluator) และ
   * หมายเหตุ ALREADY_EVALUATED เดิมห้ามแก้หลัง Submit — ทีมอนุมัติให้ Evaluator
   * แก้ผลของ "ตัวเอง" ได้ตราบที่รอบยัง OPEN (Admin ยังแกไขหรือ submit แทนไม่ได้)
   *
   * ลำดับตรวจใน transaction เดียว พร้อม lock แถวรอบแบบ FOR SHARE (เหมือน submit):
   *  1. ผู้สมัครไม่มี / รอบ DRAFT            -> 404 (IDOR)
   *  2. รอบไม่ใช่ OPEN                       -> 409 ROUND_CLOSED
   *  3. ยังไม่มีแถวผลประเมิน                    -> 404
   *  4. แถวยังเป็น DRAFT                     -> 409 EVALUATION_NOT_SUBMITTED
   *  5. บัญชีหมดอายุ                          -> 422 EVALUATOR_EXPIRED
   *  6. validateItems (score เป็นหลัก + กติกา optionId เหมือน save)
   *     + กรอก SCORED ครบทุกข้อ               -> 422 SCORES_INCOMPLETE
   *  7. payload เท่ากับ DB = no-op (200, ไม่เขียน ไม่มี audit)
   *  8. เขียนจริง: upsert items + totalScore ใหม่ + AuditLog EVALUATION_UPDATE
   *     (status ยังเป็น SUBMITTED และ submittedAt ไม่เปลี่ยน)
   * [FR-EVL-04] [FR-EVL-08] [BR-EVL-03] [BR-EVL-11] [BR-PDP-02] [BR-SCR-01]
   */
  async editSubmittedEvaluation(
    applicantId: number,
    evaluatorUser: User,
    dto: SaveMyEvaluationDto,
  ): Promise<MyEvaluationView> {
    return this.prismaService.$transaction(async (tx) => {
      // 1) ต้องรู้ roundId ก่อนเพื่อ lock — ผู้สมัครไม่มี -> 404
      const applicant = await tx.applicant.findUnique({
        where: { id: applicantId },
        select: { id: true, roundId: true },
      });
      if (applicant === null) {
        throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
      }

      const assigned = await tx.roundEvaluator.findUnique({
        where: {
          roundId_evaluatorId: {
            roundId: applicant.roundId,
            evaluatorId: evaluatorUser.id,
          },
        },
        select: { id: true },
      });
      if (assigned === null) {
        throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
      }

      // 2) Lock แถวรอบแบบ FOR SHARE (pattern เดียวกับ submit)
      await tx.$queryRaw`SELECT id FROM scholarship_rounds WHERE id = ${applicant.roundId} FOR SHARE`;

      // อ่านสถานะรอบ + เกณฑ์ย่อยหลังได้ lock
      const round = await tx.scholarshipRound.findUnique({
        where: { id: applicant.roundId },
        select: {
          status: true,
          criteria: {
            select: {
              subCriteria: {
                orderBy: SUB_CRITERIA_ORDER_BY,
                select: {
                  id: true,
                  title: true,
                  type: true,
                  maxScore: true,
                  allowComment: true,
                  sortOrder: true,
                  options: {
                    orderBy: { sortOrder: 'asc' },
                    select: {
                      id: true,
                      label: true,
                      score: true,
                      sortOrder: true,
                    },
                  },
                },
              },
            },
          },
        },
      });
      const roundStatus = round === null ? RoundStatus.DRAFT : round.status;
      const subCriteriaList: SubCriteriaRow[] =
        round === null || round.criteria === null
          ? []
          : round.criteria.subCriteria;

      // รอบ DRAFT = เหมือนไม่พบ (กัน IDOR) ส่วนรอบ CLOSED = 409 [BR-EVL-12]
      if (roundStatus === RoundStatus.DRAFT) {
        throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
      }
      if (roundStatus !== RoundStatus.OPEN) {
        throw new AppException('ROUND_CLOSED', HttpStatus.CONFLICT);
      }

      // 3) ผลของ "ตัวเอง" เท่านั้น (peer-blind) [BR-SCR-01]
      const evaluation = await tx.evaluation.findUnique({
        where: {
          evaluatorId_applicantId: {
            evaluatorId: evaluatorUser.id,
            applicantId: applicantId,
          },
        },
        select: {
          ...EVALUATION_SELECT,
          items: {
            select: {
              subCriteriaId: true,
              score: true,
              comment: true,
              textValue: true,
              optionId: true,
            },
          },
        },
      });
      if (evaluation === null) {
        throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
      }

      // 4) PATCH ใช้ได้เฉพาะผลที่ Submit แล้ว — Draft ยังใช้ PUT (auto-save) ตามเดิม
      if (evaluation.status !== EvaluationStatus.SUBMITTED) {
        throw new AppException('EVALUATION_NOT_SUBMITTED', HttpStatus.CONFLICT);
      }

      // 5) บัญชีหมดอายุ = แก้ไม่ได้ (422 EVALUATOR_EXPIRED)
      if (this.isAccountExpired(evaluatorUser)) {
        throw new AppException(
          'EVALUATOR_EXPIRED',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }

      // 6) ตรวจค่า items ด้วยกติกาเดียวกับ save (score เป็นหลัก + optionId hint)
      const derivedOptions = this.validateItems(dto.items, subCriteriaList);

      // 6.1) หลังรวมกับค่าเดิมแล้ว ต้องมีคะแนนครบทุกข้อ SCORED [BR-EVL-11]
      const mergedItems = this.mergeItems(
        subCriteriaList,
        evaluation.items,
        dto.items,
        derivedOptions,
      );
      const mergedById = new Map(
        mergedItems.map((item) => [item.subCriteriaId, item]),
      );
      const missingTitles: string[] = [];
      for (const subCriteria of subCriteriaList) {
        if (subCriteria.type !== SubCriteriaType.SCORED) {
          continue;
        }
        if ((mergedById.get(subCriteria.id)?.score ?? null) === null) {
          missingTitles.push(subCriteria.title);
        }
      }
      if (missingTitles.length > 0) {
        throw new AppException(
          'SCORES_INCOMPLETE',
          HttpStatus.UNPROCESSABLE_ENTITY,
          { items: missingTitles },
        );
      }

      // 7) No-op: payload ตรงกับ DB ทุกฟิลด์ -> 200 ไม่เขียน DB และไม่มี audit
      if (!this.hasChanges(evaluation.items, dto.items, derivedOptions)) {
        return this.buildView(
          applicantId,
          evaluation,
          subCriteriaList,
          mergedItems,
          roundStatus,
          evaluatorUser,
        );
      }

      // 8) เขียนจริงใน transaction เดียว: items + totalScore + AuditLog
      for (const item of dto.items) {
        const updateData: {
          score?: number | null;
          comment?: string | null;
          textValue?: string | null;
          optionId?: number | null;
        } = {};
        const derived = derivedOptions.get(item.subCriteriaId);
        if (derived !== undefined) {
          updateData.score = derived.score;
          updateData.optionId = derived.optionId;
        } else if (item.score !== undefined) {
          updateData.score = item.score ?? null;
        }
        if (item.comment !== undefined) {
          updateData.comment = normalizeText(item.comment);
        }
        if (item.textValue !== undefined) {
          updateData.textValue = normalizeText(item.textValue);
        }
        if (Object.keys(updateData).length === 0) {
          continue;
        }
        await tx.evaluationItem.upsert({
          where: {
            evaluationId_subCriteriaId: {
              evaluationId: evaluation.id,
              subCriteriaId: item.subCriteriaId,
            },
          },
          create: {
            evaluationId: evaluation.id,
            subCriteriaId: item.subCriteriaId,
            score: updateData.score ?? null,
            comment: updateData.comment ?? null,
            textValue: updateData.textValue ?? null,
            optionId: updateData.optionId ?? null,
          },
          update: updateData,
        });
      }

      // คะแนนรวมใหม่ (เฉพาะ SCORED) [FR-SCR-02] [BR-SCR-02]
      const totalScore = sumScoredTotal(
        subCriteriaList.map((subCriteria) => ({
          type: subCriteria.type,
          score: mergedById.get(subCriteria.id)?.score ?? null,
        })),
      );

      // status + submittedAt คงเดิม (ยังเป็นผลที่ส่งแล้ว ไม่ใช่ draft ใหม่)
      const updated = await tx.evaluation.update({
        where: { id: evaluation.id },
        data: { totalScore: totalScore, updatedAt: new Date() },
        select: EVALUATION_SELECT,
      });

      // [BR-PDP-02] บันทึกค่าเดิม/ค่าใหม่ของการแก้ไข
      await tx.auditLog.create({
        data: {
          actorId: evaluatorUser.id,
          action: AuditAction.EVALUATION_UPDATE,
          entityType: 'Evaluation',
          entityId: String(evaluation.id),
          roundId: applicant.roundId,
          oldValue: {
            status: EvaluationStatus.SUBMITTED,
            totalScore: evaluation.totalScore,
          },
          newValue: {
            status: EvaluationStatus.SUBMITTED,
            totalScore,
          },
        },
      });

      return this.buildView(
        applicantId,
        updated,
        subCriteriaList,
        mergedItems,
        roundStatus,
        evaluatorUser,
      );
    });
  }

  /** บัญชีหมดอายุ = expiresAt อยู่ในอดีต (ยัง active อยู่เพราะผ่าน SessionAuthGuard มาแล้ว) [BR-USR-11] */
  private isAccountExpired(user: User): boolean {
    return user.expiresAt !== null && user.expiresAt.getTime() < Date.now();
  }

  /**
   * ตรวจค่า items ทุกข้อก่อนเขียนข้อมูล (โยนข้อแรกที่เจอ)
   * กรณีที่ spec ไม่มี errorCode กำกับใช้ 400 BAD_REQUEST + params.messages
   * ตามแนวทางเดียวกับ ValidationPipe ใน Step 2
   *
   * @returns map subCriteriaId -> ค่า score/optionId ที่ server คำนวณจาก option
   *   ที่เลือก (feature 1) — ข้อที่ไม่มีตัวเลือกจะไม่อยู่ใน map (พฤติกรรมเดิม)
   */
  private validateItems(
    items: EvaluationItemScoreDto[],
    subCriteriaList: SubCriteriaRow[],
  ): Map<number, DerivedOptionValue> {
    const subCriteriaById = new Map(
      subCriteriaList.map((subCriteria) => [subCriteria.id, subCriteria]),
    );
    const derivedById = new Map<number, DerivedOptionValue>();

    for (const item of items) {
      // (ก) id ที่ไม่อยู่ในเกณฑ์ของรอบนี้ -> 400 (spec ไม่มีรหัสเฉพาะ)
      const subCriteria = subCriteriaById.get(item.subCriteriaId);
      if (subCriteria === undefined) {
        throw new AppException('BAD_REQUEST', HttpStatus.BAD_REQUEST, {
          messages: [`items: ไม่มีเกณฑ์ย่อย id ${item.subCriteriaId} ในรอบนี้`],
        });
      }

      // (ข) ห้ามส่ง comment ไปที่ข้อที่ allowComment = false [FR-EVL-06] [BR-EVL-04]
      if (
        item.comment !== undefined &&
        normalizeText(item.comment) !== null &&
        !subCriteria.allowComment
      ) {
        throw new AppException('BAD_REQUEST', HttpStatus.BAD_REQUEST, {
          messages: [`items: หัวข้อ "${subCriteria.title}" ไม่เปิดรับ Comment`],
        });
      }

      // (ค) ห้ามส่ง score ไปที่เกณฑ์ย่อยแบบ TEXT [FR-EVL-05]
      if (
        item.score !== undefined &&
        item.score !== null &&
        subCriteria.type !== SubCriteriaType.SCORED
      ) {
        throw new AppException('BAD_REQUEST', HttpStatus.BAD_REQUEST, {
          messages: [`items: หัวข้อ "${subCriteria.title}" ไม่มีคะแนน`],
        });
      }

      // (ง) score ที่ client ส่งมาเป็นค่าที่ใช้บันทึกจริง (authoritative) [BR-EVL-03]
      //     ต้องเป็นจำนวนเต็ม 0 ถึง maxScore ไม่งั้น 422 SCORE_OUT_OF_RANGE
      //     ครอบคลุมค่าติดลบ ทศนิยม ไม่ใช่ตัวเลข และค่าเกินคะแนนเต็ม (MSG-15)
      //     ตรวจทุกข้อ SCORED ไม่ว่าจะมีตัวเลือกหรือไม่
      if (
        item.score !== undefined &&
        item.score !== null &&
        subCriteria.type === SubCriteriaType.SCORED
      ) {
        const score = item.score;
        const maxScore = subCriteria.maxScore;
        if (
          typeof score !== 'number' ||
          !Number.isInteger(score) ||
          score < 0 ||
          (maxScore !== null && score > maxScore)
        ) {
          throw new AppException(
            'SCORE_OUT_OF_RANGE',
            HttpStatus.UNPROCESSABLE_ENTITY,
            { max: maxScore },
          );
        }
      }

      // (จ) เกณฑ์ย่อยที่มีตัวเลือก (feature 1): ตัวเลือกเป็น preset ของช่องคะแนน
      //     ไม่ใช่ตัวกำหนดคะแนนเพียงอย่างเดียว — score จาก client ยังเป็นค่าหลัก
      //     - optionId ที่ส่งมา (ไม่ null) ต้องเป็นของเกณฑ์ย่อยนี้ ไม่งั้น 422 OPTION_MISMATCH
      //     - ส่ง score: บันทึกตามที่ส่ง; เก็บ optionId เฉพาะเมื่อ score ตรงกับ option นั้น
      //     - ไม่ส่ง score แต่ส่ง optionId: derive score จาก option (รองรับ frontend เดิม)
      //     - optionId: null = ล้างคำตอบ (score เป็น null คู่กัน)
      //     - ไม่ส่งทั้งคู่ (เช่นส่งเฉพาะ comment) -> ไม่แตะคะแนน
      //     - ส่ง score โดยไม่ส่ง optionId: เก็บ optionId ก็ต่อเมื่อมี option ที่คะแนน
      //       ตรงกันเพียงตัวเดียว (หลายตัวเลือกคะแนนเท่ากัน = กำกวม -> null)
      //     ข้อที่ไม่มีตัวเลือก: ฟิลด์ optionId ถูกเพิกเฉย (ไม่เข้าบล็อกนี้)
      const options = subCriteria.options;
      if (options.length > 0 && subCriteria.type === SubCriteriaType.SCORED) {
        let hintedOption: SubCriteriaOptionRow | undefined;
        if (item.optionId !== undefined && item.optionId !== null) {
          hintedOption = options.find((row) => row.id === item.optionId);
          if (hintedOption === undefined) {
            throw new AppException(
              'OPTION_MISMATCH',
              HttpStatus.UNPROCESSABLE_ENTITY,
              { subCriteriaId: item.subCriteriaId, optionId: item.optionId },
            );
          }
        }

        let resolved: DerivedOptionValue | undefined;
        if (item.score !== undefined) {
          // score มาก่อนเสมอ: null = ล้างคำตอบ, ตัวเลข = บันทึกตามที่ส่ง
          if (item.score === null) {
            resolved = { score: null, optionId: null };
          } else {
            let optionId: number | null = null;
            if (hintedOption !== undefined) {
              // ส่ง optionId มาด้วย: เก็บเฉพาะเมื่อคะแนนตรงกับตัวเลือกนั้น
              optionId =
                hintedOption.score === item.score ? hintedOption.id : null;
            } else if (item.optionId === undefined) {
              const matches = options.filter((row) => row.score === item.score);
              optionId = matches.length === 1 ? matches[0].id : null;
            }
            resolved = { score: item.score, optionId };
          }
        } else if (item.optionId !== undefined) {
          // ไม่ส่ง score: optionId เป็นตัวกำหนดคะแนน (เข้ากันได้กับ frontend เดิม)
          // optionId: null -> hintedOption เป็น undefined -> ล้างคำตอบ
          resolved =
            hintedOption === undefined
              ? { score: null, optionId: null }
              : { score: hintedOption.score, optionId: hintedOption.id };
        }
        if (resolved !== undefined) {
          derivedById.set(item.subCriteriaId, resolved);
        }
      }

      // (จ) ห้ามส่ง textValue ไปที่เกณฑ์ย่อยแบบ SCORED [FR-EVL-06]
      if (
        item.textValue !== undefined &&
        normalizeText(item.textValue) !== null &&
        subCriteria.type !== SubCriteriaType.TEXT
      ) {
        throw new AppException('BAD_REQUEST', HttpStatus.BAD_REQUEST, {
          messages: [
            `items: หัวข้อ "${subCriteria.title}" ไม่ใช่เกณฑ์ย่อยแบบข้อความ`,
          ],
        });
      }
    }

    return derivedById;
  }

  /**
   * ตรวจว่า payload มีฟิลด์ไหนเปลี่ยนจากที่บันทึกไว้หรือไม่
   * ฟิลด์ที่ "ไม่ได้ส่งมา" ถือว่าไม่เปลี่ยน (ส่งเฉพาะส่วนที่แก้ก็ได้)
   * ข้อที่มีตัวเลือกเทียบ "ค่าที่จะบันทึก" (score + optionId ที่ตรงกับคะแนน)
   * ซึ่ง derive มาจาก score/optionId ที่ client ส่งมาแล้ว
   */
  private hasChanges(
    storedItems: StoredItemRow[],
    items: EvaluationItemScoreDto[],
    derivedById: Map<number, DerivedOptionValue>,
  ): boolean {
    const storedById = new Map(
      storedItems.map((item) => [item.subCriteriaId, item]),
    );

    return items.some((item) => {
      const stored = storedById.get(item.subCriteriaId);
      const currentScore = stored?.score ?? null;
      const currentComment = stored?.comment ?? null;
      const currentTextValue = stored?.textValue ?? null;

      const derived = derivedById.get(item.subCriteriaId);
      if (derived !== undefined) {
        if (
          derived.score !== currentScore ||
          (derived.optionId ?? null) !== (stored?.optionId ?? null)
        ) {
          return true;
        }
      } else if (
        item.score !== undefined &&
        (item.score ?? null) !== currentScore
      ) {
        return true;
      }
      if (
        item.comment !== undefined &&
        normalizeText(item.comment) !== currentComment
      ) {
        return true;
      }
      if (
        item.textValue !== undefined &&
        normalizeText(item.textValue) !== currentTextValue
      ) {
        return true;
      }
      return false;
    });
  }

  /**
   * รวมค่าที่บันทึกไว้เดิมกับค่าใน payload เพื่อสร้าง response
   * ข้อที่ไม่ได้ส่งมาคงค่าเดิม ข้อที่ส่งมาใช้ค่าใหม่ (รายการซ้ำ รายการหลังชนะ)
   * ข้อที่มีตัวเลือกใช้ค่าที่จะบันทึกจริง (score + optionId ที่ตรงกัน)
   */
  private mergeItems(
    subCriteriaList: SubCriteriaRow[],
    storedItems: StoredItemRow[],
    items: EvaluationItemScoreDto[],
    derivedById: Map<number, DerivedOptionValue>,
  ): StoredItemRow[] {
    const storedById = new Map(
      storedItems.map((item) => [item.subCriteriaId, item]),
    );
    const sentById = new Map(items.map((item) => [item.subCriteriaId, item]));

    return subCriteriaList.map((subCriteria) => {
      const stored = storedById.get(subCriteria.id);
      const sent = sentById.get(subCriteria.id);
      const merged: StoredItemRow = {
        subCriteriaId: subCriteria.id,
        score: stored?.score ?? null,
        comment: stored?.comment ?? null,
        textValue: stored?.textValue ?? null,
        optionId: stored?.optionId ?? null,
      };
      if (sent === undefined) {
        return merged;
      }
      const derived = derivedById.get(subCriteria.id);
      if (derived !== undefined) {
        return {
          subCriteriaId: subCriteria.id,
          score: derived.score,
          optionId: derived.optionId,
          comment:
            sent.comment === undefined
              ? merged.comment
              : normalizeText(sent.comment),
          textValue:
            sent.textValue === undefined
              ? merged.textValue
              : normalizeText(sent.textValue),
        };
      }
      return {
        subCriteriaId: subCriteria.id,
        score: sent.score === undefined ? merged.score : (sent.score ?? null),
        comment:
          sent.comment === undefined
            ? merged.comment
            : normalizeText(sent.comment),
        textValue:
          sent.textValue === undefined
            ? merged.textValue
            : normalizeText(sent.textValue),
        optionId: merged.optionId,
      };
    });
  }

  /** สร้าง response รูปเดียวกับ GET my-evaluation (OpenAPI MyEvaluationResponseDto) */
  private buildView(
    applicantId: number,
    evaluation: EvaluationRow,
    subCriteriaList: SubCriteriaRow[],
    storedItems: StoredItemRow[],
    roundStatus: RoundStatus,
    evaluatorUser: User,
  ): MyEvaluationView {
    const storedById = new Map(
      storedItems.map((item) => [item.subCriteriaId, item]),
    );

    const items: MyEvaluationItemView[] = subCriteriaList.map((subCriteria) => {
      const stored = storedById.get(subCriteria.id);
      const embedded: EmbeddedSubCriteria = {
        id: subCriteria.id,
        title: subCriteria.title,
        type: subCriteria.type,
        maxScore: subCriteria.maxScore,
        allowComment: subCriteria.allowComment,
        sortOrder: subCriteria.sortOrder,
        options: subCriteria.options,
      };
      return {
        subCriteriaId: subCriteria.id,
        // ยังไม่กรอกคืน null เสมอ ไม่ใช่ 0 [FR-EVL-07] [BR-EVL-07]
        score: stored?.score ?? null,
        comment: stored?.comment ?? null,
        textValue: stored?.textValue ?? null,
        optionId: stored?.optionId ?? null,
        subCriteria: embedded,
      };
    });

    // Draft ในรอบที่ปิดแล้ว = อ่านอย่างเดียว (กรณีนี้ถูกปฏิเสธไปก่อนแล้ว)
    const isLocked =
      evaluation.status === EvaluationStatus.DRAFT &&
      roundStatus === RoundStatus.CLOSED;

    return {
      evaluationId: evaluation.id,
      applicantId: applicantId,
      status: evaluation.status,
      isLocked: isLocked,
      // แก้ไขได้เฉพาะ Submitted + รอบ OPEN + บัญชียังไม่หมดอายุ (Step 10.4)
      canEdit:
        evaluation.status === EvaluationStatus.SUBMITTED &&
        roundStatus === RoundStatus.OPEN &&
        !this.isAccountExpired(evaluatorUser),
      // คะแนนรวม Draft ยังไม่ทางการ (ค้าง null จนกว่าจะ Submit) [BR-EVL-10]
      totalScore: evaluation.totalScore,
      submittedAt: evaluation.submittedAt,
      updatedAt: evaluation.updatedAt,
      items: items,
    };
  }
}
