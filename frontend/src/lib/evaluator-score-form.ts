/**
 * ฟังก์ชันบริสุทธิ์ของฟอร์มประเมิน (ฝั่ง evaluator)
 * แยกออกมาจากหน้า split-screen เพื่อให้ทดสอบได้โดยไม่ต้อง render หน้าเต็ม
 *
 * คะแนนรวม/validation อิงกติกาเดิมทุกข้อ [FR-EVL-05] [BR-EVL-03] [FR-SCR-02] [BR-SCR-02]
 * Feature 1: เกณฑ์ย่อยที่มีตัวเลือกคะแนน ใช้ optionId เป็นตัวกำหนดคะแนน
 * (Intentional spec deviation from FR-CRT-13 / decision E1 — approved)
 */
import type { MyEvaluationItem, SaveEvaluationItem } from '@/types/evaluation';
import type {
  ScoreFormValue,
  ScoreFormValues,
} from '@/components/evaluator/score-input-row';

// ค่าฟอร์มว่างของ 1 ข้อ
export function emptyValue(): ScoreFormValue {
  return { score: '', comment: '', textValue: '', optionId: '' };
}

// เกณฑ์ย่อยนี้ใช้ dropdown ตัวเลือกคะแนนหรือไม่ (Feature 1)
export function hasScoreOptions(item: MyEvaluationItem): boolean {
  return (
    item.subCriteria.type === 'SCORED' &&
    (item.subCriteria.options?.length ?? 0) > 0
  );
}

// สร้างค่าฟอร์มเริ่มต้นจากผลประเมินที่โหลดมา (null -> ค่าว่าง) [FR-EVL-07]
export function buildInitialValues(items: MyEvaluationItem[]): ScoreFormValues {
  const result: ScoreFormValues = {};
  for (const item of items) {
    result[item.subCriteriaId] = {
      score: item.score === null ? '' : String(item.score),
      comment: item.comment ?? '',
      textValue: item.textValue ?? '',
      optionId: item.optionId === null ? '' : String(item.optionId),
    };
  }
  return result;
}

// ตรวจค่าคะแนนทุกข้อ: ต้องเป็นจำนวนเต็ม 0 ถึง maxScore (ทศนิยมไม่ได้ตาม backend) [FR-EVL-05] [BR-EVL-03]
export function validateScores(
  values: ScoreFormValues,
  items: MyEvaluationItem[],
  requireFilled = false,
): Record<number, string> {
  const errors: Record<number, string> = {};
  for (const item of items) {
    const isScored = item.subCriteria.type === 'SCORED';
    const val = values[item.subCriteriaId];

    if (isScored) {
      // มีตัวเลือกคะแนน: ต้องเลือก 1 ตัวเลือก (server derive score จาก optionId)
      if (hasScoreOptions(item)) {
        if ((val?.optionId ?? '') === '' && requireFilled) {
          errors[item.subCriteriaId] = 'กรุณาเลือกตัวเลือกคะแนนในข้อนี้';
        }
        continue;
      }

      const raw = val?.score ?? '';
      const max = item.subCriteria.maxScore;

      if (raw.trim() === '') {
        if (requireFilled) {
          errors[item.subCriteriaId] =
            max !== null && max !== undefined
              ? `กรุณากรอกคะแนนในข้อนี้ (เต็ม ${max} คะแนน)`
              : 'กรุณากรอกคะแนนในข้อนี้';
        }
        continue;
      }

      const numberValue = Number(raw);
      if (!Number.isInteger(numberValue) || numberValue < 0) {
        errors[item.subCriteriaId] = 'คะแนนต้องเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป';
      } else if (max !== null && max !== undefined && numberValue > max) {
        errors[item.subCriteriaId] = `คะแนนต้องไม่เกิน ${max} คะแนน`;
      }
    } else {
      const text = val?.textValue ?? '';
      if (requireFilled && text.trim() === '') {
        errors[item.subCriteriaId] = 'กรุณากรอกข้อความสรุปการประเมินในข้อนี้';
      }
    }
  }
  return errors;
}

// คำนวณคะแนนรวมสด: บวกเฉพาะเกณฑ์ SCORED ที่กรอกแล้ว (TEXT ไม่นับ, ว่างไม่บวกเป็น 0) [FR-SCR-02] [BR-SCR-02]
export function calcTotal(
  values: ScoreFormValues,
  items: MyEvaluationItem[],
): { total: number; maxTotal: number } {
  let total = 0;
  let maxTotal = 0;
  for (const item of items) {
    if (item.subCriteria.type !== 'SCORED') continue;
    maxTotal += item.subCriteria.maxScore ?? 0;
    const raw = values[item.subCriteriaId]?.score ?? '';
    if (raw === '') continue;
    const numberValue = Number(raw);
    if (Number.isInteger(numberValue) && numberValue >= 0) {
      total += numberValue;
    }
  }
  return { total, maxTotal };
}

// สร้าง body ของ PUT — ส่งเฉพาะฟิลด์ที่ตรงกับประเภทข้อเท่านั้น
export function buildPayload(
  values: ScoreFormValues,
  items: MyEvaluationItem[],
): SaveEvaluationItem[] {
  return items.map((item) => {
    const value = values[item.subCriteriaId] ?? emptyValue();
    const payload: SaveEvaluationItem = {
      subCriteriaId: item.subCriteriaId,
    };
    if (item.subCriteria.type === 'SCORED') {
      if (hasScoreOptions(item)) {
        // ส่งเฉพาะ optionId — server คำนวณ score เอง; null = ล้างคำตอบ
        payload.optionId = value.optionId === '' ? null : Number(value.optionId);
      } else {
        payload.score = value.score === '' ? null : Number(value.score);
      }
    } else {
      payload.textValue = value.textValue === '' ? null : value.textValue;
    }
    if (item.subCriteria.allowComment) {
      payload.comment = value.comment === '' ? null : value.comment;
    }
    return payload;
  });
}
