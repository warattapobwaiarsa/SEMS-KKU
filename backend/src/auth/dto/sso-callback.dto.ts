import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/**
 * Payload ที่รับจาก KKU SSO Callback (authorization code ที่ KKU ส่งกลับมา)
 */
export class SsoCallbackDto {
  @IsString()
  @IsNotEmpty({ message: 'ไม่พบรหัสยืนยันตัวตนจาก KKU SSO' })
  @MaxLength(4096)
  code!: string;
}
