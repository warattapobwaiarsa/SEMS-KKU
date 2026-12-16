import { Module } from '@nestjs/common';
import { SessionAuthGuard } from '../common/guards/session-auth.guard';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SsoRateLimitGuard } from './sso-rate-limit.guard';

@Module({
  imports: [PrismaModule],
  controllers: [AuthController],
  providers: [AuthService, SessionAuthGuard, SsoRateLimitGuard],
  exports: [AuthService, SessionAuthGuard],
})
export class AuthModule {}
