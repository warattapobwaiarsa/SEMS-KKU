import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { AppException } from '../common/exceptions/app.exception';

interface RateBucket {
  count: number;
  resetAt: number;
}

interface HttpRequestLike {
  ip?: string;
}

const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 30;

/**
 * Rate limiter สำหรับ POST /api/v1/auth/sso/callback (30 คำขอ/นาที/IP ตาม API Spec)
 * ใช้ request.ip ที่ Express คำนวณตามค่า trust proxy เพื่อกันการปลอม X-Forwarded-For
 */
@Injectable()
export class SsoRateLimitGuard implements CanActivate {
  private readonly buckets = new Map<string, RateBucket>();

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<HttpRequestLike>();
    const clientIp = request.ip || 'unknown';

    const now = Date.now();
    const existing = this.buckets.get(clientIp);

    if (!existing || now >= existing.resetAt) {
      this.buckets.set(clientIp, { count: 1, resetAt: now + WINDOW_MS });
      this.pruneExpired(now);
      return true;
    }

    if (existing.count >= MAX_REQUESTS_PER_WINDOW) {
      throw new AppException('RATE_LIMITED', HttpStatus.TOO_MANY_REQUESTS);
    }

    existing.count += 1;
    return true;
  }

  private pruneExpired(now: number): void {
    if (this.buckets.size <= 500) {
      return;
    }
    for (const [key, bucket] of this.buckets.entries()) {
      if (now >= bucket.resetAt) {
        this.buckets.delete(key);
      }
    }
  }
}
