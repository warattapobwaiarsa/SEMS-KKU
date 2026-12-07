import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { UserRole } from '@prisma/client';

export class QueryUsersDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return undefined;
  })
  @IsBoolean()
  isActive?: boolean;
}

export class CreateUserDto {
  @IsString()
  @IsNotEmpty({ message: 'กรุณาระบุชื่อ-นามสกุล' })
  name: string;

  @IsEmail({}, { message: 'รูปแบบอีเมลไม่ถูกต้อง' })
  @IsNotEmpty({ message: 'กรุณาระบุอีเมล' })
  email: string;

  @IsString()
  @MinLength(8, { message: 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร' })
  password: string;

  @IsEnum(UserRole, { message: 'บทบาทต้องเป็น ADMIN หรือ EVALUATOR' })
  role: UserRole;

  @IsOptional()
  @IsString()
  expiresAt?: string | null;
}

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'ชื่อ-นามสกุลต้องไม่เป็นค่าว่าง' })
  name?: string;

  @IsOptional()
  @IsEnum(UserRole, { message: 'บทบาทต้องเป็น ADMIN หรือ EVALUATOR' })
  role?: UserRole;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร' })
  password?: string;

  @IsOptional()
  expiresAt?: string | null;
}

export class ConfirmUserImportDto {
  @IsString()
  @IsNotEmpty({ message: 'ไม่พบโทเคนสำหรับยืนยันการนำเข้า' })
  previewToken: string;

  @IsOptional()
  @IsEnum(UserRole, { message: 'บทบาทเริ่มต้นต้องเป็น ADMIN หรือ EVALUATOR' })
  defaultRole?: UserRole = UserRole.EVALUATOR;
}
