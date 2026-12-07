import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { UserExcelParserService } from './user-excel-parser.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [PrismaModule],
  controllers: [UsersController],
  providers: [UsersService, UserExcelParserService],
  exports: [UsersService],
})
export class UsersModule {}
