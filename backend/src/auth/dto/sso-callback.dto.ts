import { IsEmail, IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * Payload ที่รับจาก KKU SSO Callback หรือ Dev/Staging SSO Simulator
 */
export class SsoCallbackDto {
  @IsEmail({}, { message: 'รูปแบบอีเมลไม่ถูกต้อง' })
  @MaxLength(255)
  email!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4096)
  code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8192)
  assertion?: string;
}
