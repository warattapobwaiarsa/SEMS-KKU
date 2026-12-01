import { IsNumber, IsString } from 'class-validator';

/**
 * ตัวเลือกคะแนน (dropdown) 1 รายการของเกณฑ์ย่อยแบบ SCORED — Feature 1
 *
 * ⚠️ Spec deviation: docs FR-CRT-13 / คำตัดสิน E1 ระบุว่า "ไม่เก็บ/แสดง rubric
 *    ในเกณฑ์ย่อย" แต่ทีมอนุมัติให้เพิ่มตัวเลือกคะแนนนี้ (ดู report.md "spec deviations")
 *
 * การตรวจ:
 * - label: ห้ามว่าง/ห้ามซ้ำในเกณฑ์ย่อยเดียวกัน -> ตรวจที่ service
 *   (โยน 400 BAD_REQUEST + params.messages รูปเดียวกับ evaluation module)
 * - score: ต้องเป็นจำนวนเต็ม 0..maxScore [BR-EVL-03] -> ตรวจที่ service
 *   (โยน 422 SCORE_OUT_OF_RANGE) จึงใช้ @IsNumber() ที่นี่เพื่อกันแค่
 *   ค่าที่ไม่ใช่ number (string/object) เท่านั้น ไม่ตรวจ integer/ช่วงที่ DTO
 *   เพื่อไม่ให้ ValidationPipe (400) ตัดหน้า error ตาม spec
 */
export class SubCriteriaOptionDto {
  @IsString()
  label: string;

  @IsNumber()
  score: number;
}
