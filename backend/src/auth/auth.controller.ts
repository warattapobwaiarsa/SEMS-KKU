import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { SESSION_COOKIE_NAME } from '../common/cookie.util';
import { AppException } from '../common/exceptions/app.exception';
import {
  type RequestWithSession,
  SessionAuthGuard,
} from '../common/guards/session-auth.guard';
import { getIdleTimeoutSeconds } from '../common/guards/session-auth.util';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import type { SessionUserDto } from './dto/session-user.dto';
import { SsoCallbackDto } from './dto/sso-callback.dto';
import { SsoRateLimitGuard } from './sso-rate-limit.guard';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private isSecureCookie(): boolean {
    const override = process.env.COOKIE_SECURE?.trim().toLowerCase();
    if (override === 'true') return true;
    if (override === 'false') return false;
    return process.env.NODE_ENV === 'production';
  }

  private setSessionCookie(response: Response, sessionId: string): void {
    response.cookie(SESSION_COOKIE_NAME, sessionId, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.isSecureCookie(),
      path: '/',
      maxAge: getIdleTimeoutSeconds() * 1000,
    });
  }

  /**
   * POST /api/v1/auth/login
   * เข้าสู่ระบบด้วยอีเมลและรหัสผ่าน สร้าง session เดียวต่อบัญชี และตั้ง HttpOnly Cookie
   */
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SsoRateLimitGuard)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SessionUserDto> {
    const { sessionId, user } = await this.authService.loginWithPassword(dto);
    this.setSessionCookie(response, sessionId);
    return user;
  }

  /**
   * POST /api/v1/auth/sso/callback
   * รับผลยืนยันตัวตนจาก KKU SSO (หรือ Dev Simulator), สร้าง session เดียวต่อบัญชี และตั้ง HttpOnly Cookie
   */
  @Post('sso/callback')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SsoRateLimitGuard)
  async ssoCallback(
    @Body() dto: SsoCallbackDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SessionUserDto> {
    const { sessionId, user } = await this.authService.loginWithSso(dto);
    this.setSessionCookie(response, sessionId);
    return user;
  }

  /**
   * POST /api/v1/auth/logout
   * สิ้นสุดเซสชันปัจจุบัน ลบแถวใน user_sessions และล้าง Cookie
   */
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SessionAuthGuard)
  async logout(
    @Req() request: RequestWithSession,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ loggedOut: boolean }> {
    if (!request.user) {
      throw new AppException('UNAUTHORIZED', HttpStatus.UNAUTHORIZED);
    }

    await this.authService.logout(request.user.id, request.sessionId);

    response.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.isSecureCookie(),
      path: '/',
    });

    return { loggedOut: true };
  }

  /**
   * GET /api/v1/auth/me
   * คืนข้อมูลโปรไฟล์ผู้ใช้ปัจจุบัน พร้อม serverTime และ idleTimeoutSeconds
   */
  @Get('me')
  @UseGuards(SessionAuthGuard)
  getMe(@Req() request: RequestWithSession): SessionUserDto {
    if (!request.user) {
      throw new AppException('UNAUTHORIZED', HttpStatus.UNAUTHORIZED);
    }

    return this.authService.getMe(request.user);
  }
}
