import {
  IsString,
  IsNotEmpty,
  IsEnum,
  IsInt,
  Min,
  Max,
  IsBoolean,
  IsOptional,
  ValidateNested,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { SubCriteriaType } from '../../generated/prisma/client';
import { SubCriteriaOptionDto } from './sub-criteria-option.dto';

export class UpdateSubCriteriaDto {
  @IsOptional()
  @IsInt()
  id?: number;

  @IsInt()
  @Min(1)
  sortOrder: number;

  @IsString()
  @IsNotEmpty()
  title: string;

  @IsEnum(SubCriteriaType)
  type: SubCriteriaType;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  maxScore?: number;

  @IsOptional()
  @IsBoolean()
  allowComment?: boolean = false;

  /**
   * ตัวเลือกคะแนน (feature 1) — เฉพาะ type = SCORED เท่านั้น
   * update จะ "แทนชุดตัวเลือกเดิมทั้งหมด" (deleteMany + create) ใน tx เดิม
   */
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => SubCriteriaOptionDto)
  options?: SubCriteriaOptionDto[];
}

export class UpdateCriteriaDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  targetScore?: number;

  @ValidateNested({ each: true })
  @Type(() => UpdateSubCriteriaDto)
  @ArrayMinSize(1)
  subCriteria: UpdateSubCriteriaDto[];
}
