/**
 * ตัวเลือกคะแนน (Guide / Dropdown) สำหรับเกณฑ์ย่อยแบบ SCORED — Feature 1 [BR-EVL-03]
 *
 * ตรวจสอบความถูกต้องของตัวเลือกคะแนนในเกณฑ์ย่อย (mirror กฎฝั่ง backend):
 * - label ห้ามว่าง และห้ามซ้ำกันในเกณฑ์ย่อยเดียวกัน
 * - score ต้องเป็นจำนวนเต็มตั้งแต่ 0 ถึง maxScore
 */
export interface SubCriteriaOptionDraft {
  label: string;
  score: number;
}

export function validateSubCriteriaOptions(
  options: SubCriteriaOptionDraft[],
  maxScore: number,
): string | null {
  if (!options || options.length === 0) return null;

  const seen = new Set<string>();
  for (let i = 0; i < options.length; i++) {
    const opt = options[i];
    const trimmed = opt.label.trim();
    if (!trimmed) {
      return `ตัวเลือกที่ ${i + 1}: กรุณาระบุชื่อตัวเลือก (ห้ามเว้นว่าง)`;
    }
    if (seen.has(trimmed)) {
      return `ตัวเลือก "${trimmed}" ซ้ำกันในเกณฑ์ย่อยเดียวกัน`;
    }
    seen.add(trimmed);

    if (
      typeof opt.score !== 'number' ||
      !Number.isInteger(opt.score) ||
      opt.score < 0 ||
      (Number.isInteger(maxScore) && maxScore > 0 && opt.score > maxScore)
    ) {
      const maxText = Number.isInteger(maxScore) && maxScore > 0 ? maxScore : 0;
      return `ตัวเลือก "${trimmed}": คะแนนต้องเป็นจำนวนเต็มตั้งแต่ 0 ถึง ${maxText}`;
    }
  }
  return null;
}
