/** ค่าคงที่ทางธุรกิจที่ใช้ร่วมกันทั้งฝั่ง Admin */

/** คะแนนเต็มเป้าหมายเริ่มต้นของชุดเกณฑ์ */
export const DEFAULT_TARGET_SCORE = 100;

/** เกณฑ์แสดงสีของคะแนนผลประเมิน */
export const SCORE_LEVEL_THRESHOLDS = {
  good: 80,
  pass: 60,
} as const;

/** ปีการศึกษาปัจจุบันในรูปแบบ พ.ศ. */
export function getCurrentAcademicYearBE(date: Date = new Date()): number {
  return date.getFullYear() + 543;
}
