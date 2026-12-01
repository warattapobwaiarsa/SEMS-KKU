import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

/**
 * 1 ข้อใน body ของ PUT my-evaluation
 * ตาม OpenAPI `EvaluationItemScoreDto` (มีแค่ subCriteriaId บังคับ)
 */
export class EvaluationItemScoreDto {
  /** id ของเกณฑ์ย่อยในชุดเกณฑ์ของรอบนี้ */
  @IsInt()
  @Min(1)
  subCriteriaId: number;

  /**
   * คะแนนจำนวนเต็ม 0 ถึง maxScore ของข้อนั้น [FR-EVL-05] [BR-EVL-03]
   * - ไม่ส่ง หรือ null = ยังไม่กรอก เก็บเป็น null ห้ามเป็น 0 [FR-EVL-07] [BR-EVL-07]
   * - การตรวจช่วงค่าทำที่ service เพราะ maxScore ต่างกันทุกข้อ (โยน 422 SCORE_OUT_OF_RANGE)
   */
  @IsOptional()
  @IsNumber()
  score?: number | null;

  /** ความคิดเห็น รับเฉพาะข้อที่ allowComment = true เท่านั้น (ตรวจที่ service) [FR-EVL-06] [BR-EVL-04] */
  @IsOptional()
  @IsString()
  comment?: string | null;

  /** ข้อความของเกณฑ์ย่อยแบบ TEXT (ไม่บังคับ ไม่จำกัดความยาว) [FR-EVL-06] [BR-EVL-05] */
  @IsOptional()
  @IsString()
  textValue?: string | null;

  /**
   * ตัวเลือกคะแนนที่เลือก (feature 1) — เฉพาะเกณฑ์ย่อยที่มี options เท่านั้น
   * เป็น "hint" ของช่องคะแนน ไม่ใช่ตัวกำหนดคะแนนเพียงอย่างเดียว
   * - ต้องเป็น option ของเกณฑ์ย่อยนี้เท่านั้น ไม่งั้น 422 OPTION_MISMATCH
   * - ถ้าส่ง score ด้วย: score คือค่าที่บันทึก; server เก็บ optionId เมื่อ score
   *   ตรงกับ option นั้นเท่านั้น ไม่งั้นเก็บเป็น null
   * - ถ้าส่งเฉพาะ optionId: server derive score จาก option (รองรับ frontend เดิม)
   * - null = ล้างคำตอบ (score เป็น null คู่กัน), ไม่ส่ง = ไม่แตะคะแนน
   * - เกณฑ์ย่อยที่ไม่มีตัวเลือก: ฟิลด์นี้ถูกเพิกเฉย พฤติกรรมกรอกคะแนนเหมือนเดิม
   * [BR-EVL-03]
   */
  @IsOptional()
  @IsInt()
  @Min(1)
  optionId?: number | null;
}

/**
 * Body ของ PUT /api/v1/applicants/:applicantId/my-evaluation (Auto-save / Upsert Draft)
 * ตาม OpenAPI `UpsertDraftEvaluationDto`
 *
 * หมายเหตุ (CORE version): ฟิลด์ clientUpdatedAt รับไว้ตาม spec แต่
 * "ไม่ตรวจ STALE_VERSION" — ข้าม concurrency check ตามที่ตัดสินใจไว้
 */
export class SaveMyEvaluationDto {
  /** รายการคะแนนที่ต้องการบันทึก (อย่างน้อย 1 ข้อ) [FR-EVL-04] */
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => EvaluationItemScoreDto)
  items: EvaluationItemScoreDto[];

  /** Optimistic lock timestamp ของ spec — CORE ไม่ใช้ แต่ยอมรับไม่ให้ frontend โดน 400 */
  @IsOptional()
  @IsDateString()
  clientUpdatedAt?: string;
}
