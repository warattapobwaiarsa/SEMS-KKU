import { IsOptional, IsString } from 'class-validator';

/**
 * Query parameters สำหรับส่งออกคะแนนดิบการประเมินเป็นไฟล์ Excel
 */
export class ExportRawScoresQueryDto {
  @IsOptional()
  @IsString()
  faculty?: string;
}
