import { HttpStatus } from '@nestjs/common';
import { User } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AppException } from '../exceptions/app.exception';

export const DEFAULT_IDLE_TIMEOUT_SECONDS = 3600;
const ACTIVITY_TOUCH_THRESHOLD_MS = 10_000;

export function getIdleTimeoutSeconds(): number {
  const raw = process.env.SESSION_IDLE_TIMEOUT_SECONDS;
  if (!raw) {
    return DEFAULT_IDLE_TIMEOUT_SECONDS;
  }
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0
    ? parsed
    : DEFAULT_IDLE_TIMEOUT_SECONDS;
}

/**
 * Validates a session ID against `user_sessions`, checks user active status
 * and 60-minute idle timeout, and updates `lastActivityAt`.
 */
export async function resolveUserFromSessionId(
  prismaService: PrismaService,
  sessionId: string,
): Promise<User> {
  const session = await prismaService.userSession.findUnique({
    where: { sessionId },
    include: { user: true },
  });

  if (!session) {
    throw new AppException('SESSION_REPLACED', HttpStatus.UNAUTHORIZED);
  }

  if (!session.user.isActive) {
    throw new AppException('ACCOUNT_DEACTIVATED', HttpStatus.UNAUTHORIZED);
  }

  const idleTimeoutMs = getIdleTimeoutSeconds() * 1000;
  const now = new Date();
  const elapsedMs = now.getTime() - session.lastActivityAt.getTime();

  if (elapsedMs > idleTimeoutMs) {
    await prismaService.userSession.deleteMany({
      where: { sessionId },
    });
    throw new AppException('SESSION_IDLE_TIMEOUT', HttpStatus.UNAUTHORIZED);
  }

  if (elapsedMs >= ACTIVITY_TOUCH_THRESHOLD_MS) {
    await prismaService.userSession.update({
      where: { id: session.id },
      data: { lastActivityAt: now },
    });
  }

  return session.user;
}
