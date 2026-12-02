import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  Min,
  ValidateNested,
} from 'class-validator';

export class AllocationAmountOptionDto {
  @IsNumber()
  @Min(1, { message: 'จำนวนเงินทุนต้องมากกว่า 0 บาท' })
  amount!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  sortOrder?: number;
}

export class UpdateAllocationOptionsDto {
  @IsArray()
  @ArrayNotEmpty({
    message: 'กรุณากำหนดตัวเลือกจำนวนเงินทุนอย่างน้อย 1 รายการ',
  })
  @ArrayMinSize(1, {
    message: 'กรุณากำหนดตัวเลือกจำนวนเงินทุนอย่างน้อย 1 รายการ',
  })
  @ValidateNested({ each: true })
  @Type(() => AllocationAmountOptionDto)
  options!: AllocationAmountOptionDto[];
}

export class SetBudgetDto {
  @IsNumber()
  @Min(0, { message: 'งบประมาณต้องไม่ต่ำกว่า 0' })
  totalBudget!: number;

  @IsOptional()
  @IsInt()
  @Min(1, { message: 'จำนวนทุนที่ให้ได้ต้องอย่างน้อย 1 ทุน' })
  maxRecipients?: number;
}

export class UpdateRoundQuotaDto {
  @IsOptional()
  @IsNumber()
  @Min(0, { message: 'งบประมาณต้องไม่ต่ำกว่า 0' })
  totalBudget?: number;

  @IsOptional()
  @IsInt()
  @Min(1, { message: 'จำนวนทุนที่ให้ได้ต้องอย่างน้อย 1 ทุน' })
  maxRecipients?: number;
}

export class AllocationItemDto {
  @IsInt()
  applicantId!: number;

  @IsBoolean()
  isAwarded!: boolean;

  @IsNumber()
  @Min(0, { message: 'จำนวนเงินจัดสรรต้องไม่ต่ำกว่า 0' })
  amount!: number;
}

export class SaveAllocationsDto {
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => AllocationItemDto)
  allocations!: AllocationItemDto[];
}
