import type { FakePrisma } from './fake-prisma';

export const SESSION_COOKIE_NAME = 'sems_session';

/**
 * สร้างค่า Cookie header สำหรับ e2e test จาก session จริงใน FakePrisma
 *
 * - user ที่มีอยู่: สร้าง session แถวใหม่ (เหมือน login สำเร็จ) แล้วคืนค่า Cookie
 * - user ที่ไม่มีอยู่: คืน sessionId ปลอมที่ไม่มีแถวใน DB -> guard ตอบ 401
 * - user ที่ถูกปิดใช้งาน: สร้าง session ได้ แต่ guard จะตอบ ACCOUNT_DEACTIVATED
 */
export function sessionCookieFor(
  fake: FakePrisma,
  userId: number,
  lastActivityAt?: Date,
): string {
  const exists = fake.data.users.some((user) => user['id'] === userId);
  if (!exists) {
    return `${SESSION_COOKIE_NAME}=unknown-${userId}`;
  }
  return `${SESSION_COOKIE_NAME}=${fake.createSession(userId, lastActivityAt)}`;
}
