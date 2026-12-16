import {
  IsString,
  IsNotEmpty,
  IsInt,
  IsNumber,
  Min,
  Max,
  MaxLength,
  IsOptional,
  IsBoolean,
  IsArray,
  ValidateNested,
  ArrayMinSize,
} from 'class-validator';
import { Transform, TransformFnParams, Type } from 'class-transformer';
import { CreateCriteriaDto } from '../../criteria/dto/create-criteria.dto';
import { SubCriteriaOptionDto } from '../../criteria/dto/sub-criteria-option.dto';
import { AllocationAmountOptionDto } from './allocation.dto';

export class CreateScholarshipRoundDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsInt()
  @Min(2550)
  @Max(2700)
  academicYear: number;

  @IsInt()
  @Min(1)
  @Max(2)
  semester: number;

  @IsOptional()
  @IsInt()
  criteriaId?: number;

  @IsOptional()
  @IsInt()
  scholarshipTypeId?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => CreateCriteriaDto)
  criteria?: CreateCriteriaDto;

  @IsArray({ message: 'กรุณากำหนดตัวเลือกจำนวนเงินทุน' })
  @ArrayMinSize(1, {
    message: 'กรุณากำหนดตัวเลือกจำนวนเงินทุนอย่างน้อย 1 รายการ',
  })
  @ValidateNested({ each: true })
  @Type(() => AllocationAmountOptionDto)
  amountOptions: AllocationAmountOptionDto[];

  @IsNumber({}, { message: 'กรุณาระบุงบประมาณรวมทั้งหมด' })
  @Min(0, { message: 'งบประมาณรวมต้องไม่ต่ำกว่า 0 บาท' })
  totalBudget: number;

  @IsInt({ message: 'กรุณาระบุจำนวนทุนการศึกษาที่ให้ได้เป็นจำนวนเต็ม' })
  @Min(1, { message: 'จำนวนทุนการศึกษาที่ให้ได้ต้องอย่างน้อย 1 ทุน' })
  maxRecipients: number;

  @IsArray({ message: 'กรุณาเลือกผู้ประเมินประจำรอบทุนอย่างน้อย 1 คน' })
  @ArrayMinSize(1, {
    message: 'กรุณาเลือกผู้ประเมินประจำรอบทุนอย่างน้อย 1 คน',
  })
  @IsInt({ each: true, message: 'รหัสผู้ประเมินต้องเป็นจำนวนเต็ม' })
  evaluatorIds: number[];
}

export class UpdateScholarshipRoundDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  name?: string;

  @IsOptional()
  @IsInt()
  @Min(2550)
  @Max(2700)
  academicYear?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2)
  semester?: number;

  @IsOptional()
  @IsInt()
  scholarshipTypeId?: number;

  @IsOptional()
  @IsBoolean()
  confirmCriteriaReset?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1, {
    message: 'กรุณากำหนดตัวเลือกจำนวนเงินทุนอย่างน้อย 1 รายการ',
  })
  @ValidateNested({ each: true })
  @Type(() => AllocationAmountOptionDto)
  amountOptions?: AllocationAmountOptionDto[];

  @IsOptional()
  @IsArray({ message: 'รายชื่อผู้ประเมินต้องเป็นรายการตัวเลข' })
  @ArrayMinSize(1, {
    message: 'กรุณาเลือกผู้ประเมินประจำรอบทุนอย่างน้อย 1 คน',
  })
  @IsInt({ each: true, message: 'รหัสผู้ประเมินต้องเป็นจำนวนเต็ม' })
  evaluatorIds?: number[];

  @IsOptional()
  @IsNumber()
  @Min(0, { message: 'งบประมาณรวมต้องไม่ต่ำกว่า 0 บาท' })
  totalBudget?: number;

  @IsOptional()
  @IsInt()
  @Min(1, { message: 'จำนวนทุนการศึกษาที่ให้ได้ต้องอย่างน้อย 1 ทุน' })
  maxRecipients?: number;
}

export class AssignRoundEvaluatorsDto {
  @IsArray({ message: 'กรุณาระบุรายชื่อผู้ประเมิน' })
  @ArrayMinSize(1, {
    message: 'กรุณาเลือกผู้ประเมินประจำรอบทุนอย่างน้อย 1 คน',
  })
  @IsInt({ each: true, message: 'รหัสผู้ประเมินต้องเป็นจำนวนเต็ม' })
  evaluatorIds: number[];
}

export class LinkCriteriaDto {
  @IsOptional()
  @IsInt()
  criteriaId: number | null;
}

export class UpdateRoundSubCriteriaOptionsDto {
  @IsInt()
  @Min(1)
  id: number;

  /** undefined = ไม่แก้ไข, [] = ล้างตัวเลือกทั้งหมด, [..] = แทนที่ทั้งชุด */
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => SubCriteriaOptionDto)
  options?: SubCriteriaOptionDto[];
}

export class UpdateRoundCriteriaOptionsDto {
  @ValidateNested({ each: true })
  @Type(() => UpdateRoundSubCriteriaOptionsDto)
  @ArrayMinSize(1)
  subCriteria: UpdateRoundSubCriteriaOptionsDto[];
}

export class CloseRoundDto {
  @IsOptional()
  @IsBoolean()
  acknowledged?: boolean;

  @IsOptional()
  @IsInt()
  acknowledgedCount?: number;
}

export class ReopenRoundDto {
  @Transform(({ value }: TransformFnParams) => {
    if (typeof value === 'string') {
      return value.trim();
    }
    return value as unknown;
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;
}
