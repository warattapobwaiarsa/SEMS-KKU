import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { User } from '@prisma/client';
import { randomBytes } from 'crypto';
import { AppException } from '../common/exceptions/app.exception';
import { getIdleTimeoutSeconds } from '../common/guards/session-auth.util';
import { PrismaService } from '../prisma/prisma.service';
import { SessionUserDto } from './dto/session-user.dto';
import { SsoCallbackDto } from './dto/sso-callback.dto';
import {
  getKkuSsoConfig,
  getKkuSsoPublicConfig,
  type KkuSsoPublicConfig,
} from './sso-config';

const ALLOWED_KKU_DOMAINS = ['@kku.ac.th', '@kkumail.com'] as const;
const KKU_SSO_TIMEOUT_MS = 10_000;

interface KkuTokenResponse {
  ok?: boolean;
  error?: string;
  accessToken?: string;
  email?: string;
}

export interface SsoLoginResult {
  sessionId: string;
  user: SessionUserDto;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(private readonly prismaService: PrismaService) {}

  /**
   * ข้อมูลสาธารณะของ KKU SSO สำหรับหน้า Login (ไม่มี client secret)
   */
  getSsoPublicConfig(): KkuSsoPublicConfig {
    return getKkuSsoPublicConfig();
  }

  /**
   * ตรวจสอบว่าอีเมลอยู่ในโดเมนของมหาวิทยาลัยขอนแก่น (@kku.ac.th หรือ @kkumail.com) [BR-USR-02]
   */
  isAllowedKkuEmail(email: string): boolean {
    const normalized = email.trim().toLowerCase();
    return ALLOWED_KKU_DOMAINS.some((domain) => normalized.endsWith(domain));
  }

  /**
   * แปลงข้อมูล User เป็น SessionUserDto พร้อม serverTime และ idleTimeoutSeconds
   */
  toSessionUserDto(user: User): SessionUserDto {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      serverTime: new Date().toISOString(),
      idleTimeoutSeconds: getIdleTimeoutSeconds(),
    };
  }

  /**
   * ดำเนินการเข้าสู่ระบบผ่าน KKU SSO Callback [FR-AUTH-01, FR-AUTH-02, FR-AUTH-03, FR-AUTH-06]
   * แลก code กับ KKU SSO API เพื่อให้ได้อีเมล แล้วจึงสร้างเซสชันของผู้ใช้ที่มีสิทธิ์ในระบบ
   */
  async loginWithSso(dto: SsoCallbackDto): Promise<SsoLoginResult> {
    const email = await this.exchangeCodeForEmail(dto.code.trim());

    const normalizedEmail = email.trim().toLowerCase();
    if (!this.isAllowedKkuEmail(normalizedEmail)) {
      throw new AppException('SSO_EMAIL_NOT_ALLOWED', HttpStatus.FORBIDDEN);
    }

    const user = await this.prismaService.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      throw new AppException('ACCOUNT_NOT_FOUND', HttpStatus.UNAUTHORIZED);
    }

    if (!user.isActive) {
      throw new AppException('ACCOUNT_DEACTIVATED', HttpStatus.UNAUTHORIZED);
    }

    return this.createUserSession(user);
  }

  /**
   * แลก authorization code กับ KKU SSO (/auth.token) และคืนอีเมลจาก KKU
   */
  private async exchangeCodeForEmail(code: string): Promise<string> {
    if (!code) {
      throw new AppException('UNAUTHORIZED', HttpStatus.UNAUTHORIZED);
    }

    const config = getKkuSsoConfig();
    if (!config) {
      throw new AppException(
        'SSO_PROVIDER_NOT_CONFIGURED',
        HttpStatus.NOT_IMPLEMENTED,
      );
    }

    let response: Response;
    try {
      response = await fetch(`${config.apiBaseUrl}/auth.token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          redirectUrl: config.redirectUrl,
          clientId: config.clientId,
          clientSecret: config.clientSecret,
        }),
        signal: AbortSignal.timeout(KKU_SSO_TIMEOUT_MS),
      });
    } catch (error) {
      this.logger.error(
        `KKU SSO token request failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new AppException('SSO_UNAVAILABLE', HttpStatus.SERVICE_UNAVAILABLE);
    }

    const payload = (await response
      .json()
      .catch(() => null)) as KkuTokenResponse | null;

    if (!response.ok || !payload || payload.ok !== true || !payload.email) {
      this.logger.warn(
        `KKU SSO rejected code exchange: status=${response.status}, error=${payload?.error ?? 'unknown'}`,
      );
      throw new AppException('SSO_AUTH_FAILED', HttpStatus.UNAUTHORIZED);
    }

    return payload.email;
  }

  /**
   * สร้างหรือแทนที่ UserSession ของผู้ใช้ (1 อุปกรณ์ต่อ 1 บัญชี) [FR-AUTH-06] [BR-EVL-08]
   */
  private async createUserSession(user: User): Promise<SsoLoginResult> {
    const sessionId = randomBytes(32).toString('hex');
    const now = new Date();

    await this.prismaService.$transaction(async (tx) => {
      await tx.userSession.upsert({
        where: { userId: user.id },
        update: {
          sessionId,
          createdAt: now,
          lastActivityAt: now,
        },
        create: {
          userId: user.id,
          sessionId,
          createdAt: now,
          lastActivityAt: now,
        },
      });
    });

    return {
      sessionId,
      user: this.toSessionUserDto(user),
    };
  }

  /**
   * สิ้นสุดเซสชันของผู้ใช้ปัจจุบัน [FR-AUTH-05]
   */
  async logout(userId: number, sessionId?: string): Promise<void> {
    await this.prismaService.userSession.deleteMany({
      where: sessionId ? { userId, sessionId } : { userId },
    });
  }

  /**
   * คืนข้อมูลโปรไฟล์ผู้ใช้ปัจจุบันสำหรับ GET /api/v1/auth/me
   */
  getMe(user: User): SessionUserDto {
    return this.toSessionUserDto(user);
  }
}
