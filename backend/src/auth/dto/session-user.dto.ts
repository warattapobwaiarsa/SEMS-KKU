import { UserRole } from '../../generated/prisma/client';

/**
 * ข้อมูลผู้ใช้และเวลาของระบบสำหรับ GET /api/v1/auth/me
 * (แยกจาก UserDto ของ Admin ตาม REST API Specification)
 */
export interface SessionUserDto {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  serverTime: string;
  idleTimeoutSeconds: number;
}
