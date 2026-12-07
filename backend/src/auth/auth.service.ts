import { HttpStatus, Injectable } from '@nestjs/common';
import { User } from '@prisma/client';
import { randomBytes } from 'crypto';
import { verifyPassword } from '../common/crypto.util';
import { AppException } from '../common/exceptions/app.exception';
import { getIdleTimeoutSeconds } from '../common/guards/session-auth.util';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { SessionUserDto } from './dto/session-user.dto';
import { SsoCallbackDto } from './dto/sso-callback.dto';

const ALLOWED_KKU_DOMAINS = ['@kku.ac.th', '@kkumail.com'] as const;

export interface SsoLoginResult {
  sessionId: string;
  user: SessionUserDto;
}

@Injectable()
export class AuthService {
  constructor(private readonly prismaService: PrismaService) {}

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
      expiresAt: user.expiresAt ? user.expiresAt.toISOString() : null,
      serverTime: new Date().toISOString(),
      idleTimeoutSeconds: getIdleTimeoutSeconds(),
    };
  }

  /**
   * เข้าสู่ระบบด้วยอีเมลและรหัสผ่าน (ใช้ระหว่างรอเชื่อมต่อ KKU SSO)
   */
  async loginWithPassword(dto: LoginDto): Promise<SsoLoginResult> {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await this.prismaService.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user || !user.passwordHash) {
      throw new AppException('INVALID_CREDENTIALS', HttpStatus.UNAUTHORIZED);
    }

    const isMatch = await verifyPassword(dto.password, user.passwordHash);
    if (!isMatch) {
      throw new AppException('INVALID_CREDENTIALS', HttpStatus.UNAUTHORIZED);
    }

    if (!user.isActive) {
      throw new AppException('ACCOUNT_DEACTIVATED', HttpStatus.UNAUTHORIZED);
    }

    return this.createUserSession(user);
  }

  /**
   * ดำเนินการเข้าสู่ระบบผ่าน KKU SSO Callback [FR-AUTH-01, FR-AUTH-02, FR-AUTH-03, FR-AUTH-06]
   */
  async loginWithSso(dto: SsoCallbackDto): Promise<SsoLoginResult> {
    const isMockAuthAllowed = process.env.ALLOW_MOCK_AUTH === 'true';
    const isProduction = process.env.NODE_ENV === 'production';

    // ใน Production ที่ไม่ได้เปิด ALLOW_MOCK_AUTH ต้องผ่านการยืนยัน assertion/code จาก KKU SSO จริง
    if (isProduction && !isMockAuthAllowed) {
      await this.verifyExternalSsoPayload(dto);
    }

    const normalizedEmail = dto.email.trim().toLowerCase();
    if (!this.isAllowedKkuEmail(normalizedEmail)) {
      throw new AppException('ACCOUNT_DEACTIVATED', HttpStatus.UNAUTHORIZED);
    }

    const user = await this.prismaService.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user || !user.isActive) {
      throw new AppException('ACCOUNT_DEACTIVATED', HttpStatus.UNAUTHORIZED);
    }

    return this.createUserSession(user);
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

  /**
   * จุดเชื่อมต่อ Adapter สำหรับ KKU SSO จริง (OAuth2 / OIDC / SAML) ที่รอระบุในสเปก [TBD]
   */
  protected verifyExternalSsoPayload(dto: SsoCallbackDto): Promise<void> {
    if (!dto.code && !dto.assertion) {
      return Promise.reject(
        new AppException('UNAUTHORIZED', HttpStatus.UNAUTHORIZED),
      );
    }
    // TODO(KKU-SSO): เชื่อมต่อ IdP verification เมื่อได้รับ OIDC/SAML config จากมหาวิทยาลัย
    return Promise.reject(
      new AppException(
        'SSO_PROVIDER_NOT_CONFIGURED',
        HttpStatus.NOT_IMPLEMENTED,
      ),
    );
  }
}
