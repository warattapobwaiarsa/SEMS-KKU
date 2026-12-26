/**
 * Guard สำหรับ "จำแนกบทบาท" บน route ที่ Admin และ Evaluator ใช้ร่วมกัน
 *
 * กฎการ resolve role:
 * 1) ต้องมี HttpOnly Cookie `sems_session` ที่ยังใช้งานได้ -> โหลด user จาก DB (ต้อง active)
 *    -> ใช้ role จาก DB (database wins)
 * 2) ถ้าไม่มี session หรือระบุตัวตนไม่ได้: ตอบ 401 UNAUTHORIZED เสมอ (Fail-Closed)
 */
import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { UserRole } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { extractSessionId } from '../cookie.util';
import { AppException } from '../exceptions/app.exception';
import { RequestWithSession } from './session-auth.guard';
import { resolveUserFromSessionId } from './session-auth.util';

export type ResolvedRole = 'ADMIN' | 'EVALUATOR' | null;

export interface RequestWithResolvedRole extends RequestWithSession {
  resolvedRole?: ResolvedRole;
  query?: Record<string, unknown>;
}

@Injectable()
export class RoleDispatchGuard implements CanActivate {
  constructor(private readonly prismaService: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<RequestWithResolvedRole>();

    const sessionId = extractSessionId(request.headers);
    if (!sessionId) {
      throw new AppException('UNAUTHORIZED', HttpStatus.UNAUTHORIZED);
    }

    const sessionUser = await resolveUserFromSessionId(
      this.prismaService,
      sessionId,
    );
    request.user = sessionUser;
    request.sessionId = sessionId;
    request.resolvedRole =
      sessionUser.role === UserRole.ADMIN ? 'ADMIN' : 'EVALUATOR';
    return true;
  }
}
