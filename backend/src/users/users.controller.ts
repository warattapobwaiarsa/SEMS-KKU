import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { UserRole } from '../generated/prisma/client';
import type { Response } from 'express';
import { Roles } from '../common/decorators/roles.decorator';
import {
  RoleDispatchGuard,
  type RequestWithResolvedRole,
} from '../common/guards/role-dispatch.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { BusinessException } from '../common/http-exception.filter';
import {
  ConfirmUserImportDto,
  CreateUserDto,
  QueryUsersDto,
  UpdateUserDto,
} from './dto/user.dto';
import { UsersService } from './users.service';

@Controller('users')
@UseGuards(RoleDispatchGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  findAll(@Query() query: QueryUsersDto) {
    return this.usersService.findAll(query);
  }

  @Post()
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  create(@Body() dto: CreateUserDto, @Req() request?: RequestWithResolvedRole) {
    return this.usersService.create(dto, request?.user?.id);
  }

  @Patch(':id')
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateUserDto,
    @Req() request?: RequestWithResolvedRole,
  ) {
    return this.usersService.update(id, dto, request?.user?.id);
  }

  @Post('import/preview')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: 5 * 1024 * 1024, // 5 MB
      },
    }),
  )
  previewImport(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BusinessException({
        errorCode: 'INVALID_EXCEL_FILE',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: 'กรุณาเลือกไฟล์ .xlsx เพื่ออัปโหลด',
      });
    }
    if (!file.originalname.toLowerCase().endsWith('.xlsx')) {
      throw new BusinessException({
        errorCode: 'INVALID_EXCEL_FILE',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: 'ไฟล์ต้องเป็นนามสกุล .xlsx เท่านั้น',
      });
    }
    return this.usersService.previewExcel(file);
  }

  @Post('import/confirm')
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  confirmImport(
    @Body() dto: ConfirmUserImportDto,
    @Req() request?: RequestWithResolvedRole,
  ) {
    return this.usersService.confirmImport(dto, request?.user?.id);
  }

  @Get('import/template')
  async downloadTemplate(@Res() res: Response) {
    const buffer = await this.usersService.getTemplateBuffer();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="users-import-template.xlsx"',
    );
    res.send(buffer);
  }
}
