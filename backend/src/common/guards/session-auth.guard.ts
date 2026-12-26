import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { User } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { extractSessionId } from '../cookie.util';
import { AppException } from '../exceptions/app.exception';
import { resolveUserFromSessionId } from './session-auth.util';

export interface RequestWithSession {
  headers: Record<string, string | string[] | undefined>;
  user?: User;
  sessionId?: string;
}

/**
 * Guard ตรวจสอบตัวตนจาก HttpOnly Cookie `sems_session` [FR-AUTH-01, FR-AUTH-06, FR-AUTH-07]
 */
@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(private readonly prismaService: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithSession>();
    const sessionId = extractSessionId(request.headers);

    if (!sessionId) {
      throw new AppException('UNAUTHORIZED', HttpStatus.UNAUTHORIZED);
    }

    const user = await resolveUserFromSessionId(this.prismaService, sessionId);
    request.user = user;
    request.sessionId = sessionId;
    return true;
  }
}
