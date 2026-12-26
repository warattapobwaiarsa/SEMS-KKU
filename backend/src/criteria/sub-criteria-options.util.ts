import { HttpStatus } from '@nestjs/common';
import { SubCriteriaType } from '../generated/prisma/client';
import { BusinessException } from '../common/http-exception.filter';

/** ตัวเลือกคะแนน 1 รายการจาก DTO (feature 1) */
export interface SubCriteriaOptionInput {
  label: string;
  score: number;
}

/** หัวข้อเกณฑ์ย่อยที่ใช้ตรวจกฎ (validateCriteriaRules รับได้ทั้ง create/update) */
export interface SubCriteriaRuleInput {
  title?: string;
  type: SubCriteriaType;
  maxScore?: number;
  options?: SubCriteriaOptionInput[];
}

export function validateCriteriaTotals(
  subCriteria: SubCriteriaRuleInput[],
  targetScore: number,
): void {
  if (!Number.isInteger(targetScore) || targetScore < 1 || targetScore > 1000) {
    throw new BusinessException({
      errorCode: 'TARGET_SCORE_OUT_OF_RANGE',
      statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      message: 'คะแนนรวมเป้าหมายต้องเป็นจำนวนเต็มตั้งแต่ 1 ถึง 1,000',
    });
  }

  const scoredItems = subCriteria.filter(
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
    if (
      typeof item.maxScore !== 'number' ||
      !Number.isInteger(item.maxScore) ||
      item.maxScore < 1 ||
      item.maxScore > targetScore
    ) {
      throw new BusinessException({
        errorCode: 'MAX_SCORE_OUT_OF_RANGE',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message:
          'คะแนนสูงสุดของเกณฑ์ย่อยแบบมีคะแนนต้องเป็นจำนวนเต็มตั้งแต่ 1 ถึงคะแนนรวมเป้าหมาย',
      });
    }
  }

  const totalScore = scoredItems.reduce(
    (sum, item) => sum + (item.maxScore ?? 0),
    0,
  );
  if (totalScore !== targetScore) {
    throw new BusinessException({
      errorCode: 'CRITERIA_SUM_NOT_TARGET',
      statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      message: `ผลรวมคะแนนต้องเท่ากับ ${targetScore} คะแนนพอดี (ปัจจุบัน: ${totalScore} คะแนน)`,
    });
  }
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
 *
 * ใช้ร่วมกันทั้ง CriteriaService และ RoundsService (แก้ไขตัวเลือกผ่านหน้าของรอบ)
 */
export function validateSubCriteriaOptions(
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
