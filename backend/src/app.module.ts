import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { CriteriaModule } from './criteria/criteria.module';
import { RoundsModule } from './rounds/rounds.module';
import { ApplicantsModule } from './applicants/applicants.module';
import { EvaluationModule } from './evaluation/evaluation.module';
import { ScholarshipTypesModule } from './scholarship-types/scholarship-types.module';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    CriteriaModule,
    RoundsModule,
    ApplicantsModule,
    EvaluationModule,
    ScholarshipTypesModule,
    UsersModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
