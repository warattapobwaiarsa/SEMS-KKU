import {
  IsString,
  IsNotEmpty,
  IsInt,
  Min,
  Max,
  MaxLength,
  IsOptional,
  IsBoolean,
  ValidateNested,
  ArrayMinSize,
} from 'class-validator';
import { Transform, TransformFnParams, Type } from 'class-transformer';
import { CreateCriteriaDto } from '../../criteria/dto/create-criteria.dto';
import { SubCriteriaOptionDto } from '../../criteria/dto/sub-criteria-option.dto';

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
