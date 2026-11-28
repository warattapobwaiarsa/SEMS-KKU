/**
 * ฟังก์ชันบริสุทธิ์ของฟอร์มประเมิน (ฝั่ง evaluator)
 * แยกออกมาจากหน้า split-screen เพื่อให้ทดสอบได้โดยไม่ต้อง render หน้าเต็ม
 *
 * คะแนนรวม/validation อิงกติกาเดิมทุกข้อ [FR-EVL-05] [BR-EVL-03] [FR-SCR-02] [BR-SCR-02]
 * Feature 1: เกณฑ์ย่อยที่มีตัวเลือกคะแนน — ตัวเลือกเป็น preset ของช่องคะแนน
 * ผู้ประเมินเลือกตัวเลือกเพื่อเติมคะแนน แล้วแก้ตัวเลขเองได้เสมอ (score เป็นค่าหลัก)
 * (Intentional spec deviation from FR-CRT-13 / decision E1 — approved)
 */
import type {
  EvaluationSubCriteriaOption,
  MyEvaluationItem,
  SaveEvaluationItem,
} from '@/types/evaluation';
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

/**
 * หา option ที่ตรงกับคะแนนที่กรอก เพื่อใช้แสดง selected ใน dropdown (deterministic)
 * กติกา:
 *  1. คะแนนว่าง/ไม่ใช่จำนวนเต็ม -> '' (ยังไม่เลือก)
 *  2. มี option ที่คะแนนตรงกันเพียงตัวเดียว -> เลือก option นั้น
 *  3. มีหลาย option คะแนนเท่ากัน และ optionId ที่เลือกไว้อยู่ในกลุ่มนั้น -> คงตัวเดิม
 *     (กัน dropdown กระพริบเปลี่ยนตัวเลือกเองเมื่อคะแนนตรงกับหลาย option)
 *  4. นอกนั้น -> '' = "กำหนดเอง" (คะแนนไม่ตรงกับ option ใด หรือกำกวม)
 * ค่านี้ยังใช้ตัดสิน optionId ที่จะส่งใน payload ด้วย จึงตรงกับที่เห็นบนจอเสมอ
 */
export function matchOptionId(
  score: string,
  options: EvaluationSubCriteriaOption[],
  selectedOptionId: string,
): string {
  const trimmed = score.trim();
  if (trimmed === '') return '';
  const numberValue = Number(trimmed);
  if (!Number.isInteger(numberValue)) return '';

  const matches = options.filter((option) => option.score === numberValue);
  if (matches.length === 1) return String(matches[0].id);
  if (
    matches.length > 1 &&
    selectedOptionId !== '' &&
    matches.some((option) => String(option.id) === selectedOptionId)
  ) {
    return selectedOptionId;
  }
  return '';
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
      // ทุกข้อ SCORED (มีหรือไม่มีตัวเลือก) ใช้ช่องคะแนนเดียวกัน: ต้องกรอกจำนวนเต็ม 0..maxScore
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
      // ส่ง score เป็นค่าหลักเสมอ (ว่าง = null = ล้างค่า) [BR-EVL-03]
      payload.score = value.score === '' ? null : Number(value.score);
      if (hasScoreOptions(item)) {
        // optionId เป็น hint: ส่งเฉพาะเมื่อคะแนนตรงกับ option (ตรงกับที่ dropdown แสดง)
        const matched = matchOptionId(
          value.score,
          item.subCriteria.options ?? [],
          value.optionId,
        );
        payload.optionId = matched === '' ? null : Number(matched);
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
