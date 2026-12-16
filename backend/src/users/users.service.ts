import { HttpStatus, Injectable } from '@nestjs/common';
import { AuditAction, Prisma, UserRole } from '@prisma/client';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { BusinessException } from '../common/http-exception.filter';
import { hashPassword } from '../common/crypto.util';
import {
  ConfirmUserImportDto,
  CreateUserDto,
  QueryUsersDto,
  UpdateUserDto,
} from './dto/user.dto';
import {
  ParsedUserRow,
  UserExcelParserService,
} from './user-excel-parser.service';

export const SAFE_USER_SELECT = {
  id: true,
  email: true,
  name: true,
  role: true,
  isActive: true,
  expiresAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

interface UserImportPreviewEntry {
  fileName: string;
  rows: ParsedUserRow[];
  createdAt: number;
}

const PREVIEW_TTL_MS = 15 * 60 * 1000;
const MAX_PREVIEW_ENTRIES = 50;

@Injectable()
export class UsersService {
  private readonly previewCache = new Map<string, UserImportPreviewEntry>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly excelParser: UserExcelParserService,
  ) {}

  private purgeExpiredPreviews(): void {
    const now = Date.now();
    for (const [token, entry] of this.previewCache.entries()) {
      if (now - entry.createdAt > PREVIEW_TTL_MS) {
        this.previewCache.delete(token);
      }
    }
  }

  async findAll(query: QueryUsersDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.UserWhereInput = {};
    if (query.role) {
      where.role = query.role;
    }
    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { email: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [
      total,
      items,
      totalAll,
      activeCount,
      inactiveCount,
      evaluatorCount,
      adminCount,
    ] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ isActive: 'desc' }, { id: 'asc' }],
        select: SAFE_USER_SELECT,
      }),
      this.prisma.user.count(),
      this.prisma.user.count({ where: { isActive: true } }),
      this.prisma.user.count({ where: { isActive: false } }),
      this.prisma.user.count({ where: { role: UserRole.EVALUATOR } }),
      this.prisma.user.count({ where: { role: UserRole.ADMIN } }),
    ]);

    return {
      data: items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
        counts: {
          totalAll,
          active: activeCount,
          inactive: inactiveCount,
          evaluator: evaluatorCount,
          admin: adminCount,
        },
      },
    };
  }

  async create(dto: CreateUserDto, actorId?: number) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    if (existing) {
      throw new BusinessException({
        errorCode: 'EMAIL_ALREADY_EXISTS',
        statusCode: HttpStatus.CONFLICT,
        message: `อีเมล ${normalizedEmail} มีอยู่ในระบบแล้ว`,
      });
    }

    const passwordHash = await hashPassword(dto.password);
    const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: dto.name.trim(),
          email: normalizedEmail,
          passwordHash,
          role: dto.role,
          isActive: true,
          expiresAt,
        },
        select: SAFE_USER_SELECT,
      });

      await tx.auditLog.create({
        data: {
          actorId: actorId ?? null,
          action: AuditAction.USER_CREATE,
          entityType: 'User',
          entityId: String(created.id),
          newValue: {
            email: created.email,
            name: created.name,
            role: created.role,
          },
        },
      });

      return created;
    });
  }

  async update(id: number, dto: UpdateUserDto, actorId?: number) {
    const existing = await this.prisma.user.findUnique({
      where: { id },
      select: SAFE_USER_SELECT,
    });

    if (!existing) {
      throw new BusinessException({
        errorCode: 'USER_NOT_FOUND',
        statusCode: HttpStatus.NOT_FOUND,
        message: 'ไม่พบข้อมูลผู้ใช้งาน',
      });
    }

    if (actorId !== undefined && id === actorId && dto.isActive === false) {
      throw new BusinessException({
        errorCode: 'CANNOT_DEACTIVATE_SELF',
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'ไม่สามารถปิดใช้งานบัญชีของตนเองได้',
      });
    }

    if (
      actorId !== undefined &&
      id === actorId &&
      dto.role !== undefined &&
      dto.role !== UserRole.ADMIN
    ) {
      throw new BusinessException({
        errorCode: 'CANNOT_CHANGE_OWN_ROLE',
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'ไม่สามารถเปลี่ยนบทบาทของบัญชีตนเองได้',
      });
    }

    if (
      existing.role === UserRole.ADMIN &&
      existing.isActive &&
      dto.isActive === false
    ) {
      const otherActiveAdmins = await this.prisma.user.count({
        where: {
          role: UserRole.ADMIN,
          isActive: true,
          id: { not: id },
        },
      });
      if (otherActiveAdmins === 0) {
        throw new BusinessException({
          errorCode: 'LAST_ACTIVE_ADMIN_REQUIRED',
          statusCode: HttpStatus.CONFLICT,
          message: 'ต้องมีบัญชีผู้ดูแลระบบที่เปิดใช้งานอยู่อย่างน้อย 1 บัญชี',
        });
      }
    }

    const updateData: Prisma.UserUpdateInput = {};
    if (dto.name !== undefined) updateData.name = dto.name.trim();
    if (dto.role !== undefined) updateData.role = dto.role;
    if (dto.isActive !== undefined) updateData.isActive = dto.isActive;
    if (dto.expiresAt !== undefined) {
      updateData.expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
    }
    if (dto.password !== undefined) {
      updateData.passwordHash = await hashPassword(dto.password);
    }

    let action: AuditAction = AuditAction.USER_UPDATE;
    if (dto.isActive !== undefined && dto.isActive !== existing.isActive) {
      action = dto.isActive
        ? AuditAction.USER_ACTIVATE
        : AuditAction.USER_DEACTIVATE;
    } else if (dto.expiresAt !== undefined) {
      action = AuditAction.USER_EXTEND_EXPIRY;
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: updateData,
        select: SAFE_USER_SELECT,
      });

      await tx.auditLog.create({
        data: {
          actorId: actorId ?? null,
          action,
          entityType: 'User',
          entityId: String(id),
          oldValue: {
            name: existing.name,
            role: existing.role,
            isActive: existing.isActive,
          },
          newValue: {
            name: updated.name,
            role: updated.role,
            isActive: updated.isActive,
          },
        },
      });

      return updated;
    });
  }

  async previewExcel(file: Express.Multer.File) {
    this.purgeExpiredPreviews();
    const parsedRows = await this.excelParser.parseUsersExcel(file.buffer);

    const emails = parsedRows.map((r) => r.email).filter((e) => Boolean(e));

    const existingUsers = await this.prisma.user.findMany({
      where: { email: { in: emails } },
      select: { email: true },
    });
    const existingSet = new Set(
      existingUsers.map((u) => u.email.toLowerCase()),
    );

    const checkedRows = parsedRows.map((row) => {
      const errors = [...row.errors];
      if (row.email && existingSet.has(row.email)) {
        errors.push('Email นี้มีอยู่ในระบบแล้ว');
      }
      return {
        ...row,
        isValid: errors.length === 0,
        errors,
      };
    });

    if (this.previewCache.size >= MAX_PREVIEW_ENTRIES) {
      const oldestKey = Array.from(this.previewCache.keys())[0];
      if (oldestKey) this.previewCache.delete(oldestKey);
    }

    const previewToken = crypto.randomUUID();
    this.previewCache.set(previewToken, {
      fileName: file.originalname,
      rows: checkedRows,
      createdAt: Date.now(),
    });

    const validRows = checkedRows.filter((r) => r.isValid).length;
    const invalidRows = checkedRows.length - validRows;

    return {
      previewToken,
      fileName: file.originalname,
      summary: {
        totalRows: checkedRows.length,
        validRows,
        invalidRows,
      },
      rows: checkedRows.map((r) => ({
        rowNumber: r.rowNumber,
        name: r.name,
        email: r.email,
        passwordLength: r.password.length,
        isValid: r.isValid,
        errors: r.errors,
      })),
    };
  }

  async confirmImport(dto: ConfirmUserImportDto, actorId?: number) {
    // นำเข้าจาก Excel สร้างได้เฉพาะ EVALUATOR — บัญชี ADMIN ต้องสร้างผ่าน endpoint สร้างผู้ใช้เท่านั้น
    if (dto.defaultRole && dto.defaultRole !== UserRole.EVALUATOR) {
      throw new BusinessException({
        errorCode: 'IMPORT_ROLE_NOT_ALLOWED',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message:
          'การนำเข้าจากไฟล์ Excel รองรับเฉพาะบทบาทผู้ประเมิน (EVALUATOR) เท่านั้น',
      });
    }

    this.purgeExpiredPreviews();
    const preview = this.previewCache.get(dto.previewToken);
    if (!preview) {
      throw new BusinessException({
        errorCode: 'PREVIEW_TOKEN_EXPIRED',
        statusCode: HttpStatus.GONE,
        message:
          'ข้อมูลตัวอย่างหมดอายุหรือไม่ถูกต้อง กรุณาอัปโหลดไฟล์ใหม่อีกครั้ง',
      });
    }

    const validRows = preview.rows.filter((r) => r.isValid);
    if (validRows.length === 0) {
      throw new BusinessException({
        errorCode: 'NO_VALID_ROWS_TO_IMPORT',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: 'ไม่พบแถวข้อมูลที่ถูกต้องสำหรับนำเข้า',
      });
    }

    const role = UserRole.EVALUATOR;
    const hashedRows = await Promise.all(
      validRows.map(async (row) => ({
        name: row.name,
        email: row.email,
        passwordHash: await hashPassword(row.password),
      })),
    );

    try {
      const createdUsers = await this.prisma.$transaction(async (tx) => {
        const emails = hashedRows.map((r) => r.email);
        const duplicates = await tx.user.findMany({
          where: { email: { in: emails } },
          select: { email: true },
        });
        if (duplicates.length > 0) {
          throw new BusinessException({
            errorCode: 'EMAIL_ALREADY_EXISTS',
            statusCode: HttpStatus.CONFLICT,
            message: `พบอีเมลซ้ำในระบบ: ${duplicates.map((d) => d.email).join(', ')}`,
          });
        }

        const inserted: Array<
          Prisma.UserGetPayload<{ select: typeof SAFE_USER_SELECT }>
        > = [];
        for (const row of hashedRows) {
          const user = await tx.user.create({
            data: {
              name: row.name,
              email: row.email,
              passwordHash: row.passwordHash,
              role,
              isActive: true,
            },
            select: SAFE_USER_SELECT,
          });
          inserted.push(user);
        }

        await tx.auditLog.create({
          data: {
            actorId: actorId ?? null,
            action: AuditAction.USER_CREATE,
            entityType: 'UserImport',
            newValue: {
              fileName: preview.fileName,
              importedCount: inserted.length,
              role,
            },
          },
        });

        return inserted;
      });

      this.previewCache.delete(dto.previewToken);
      return {
        importedCount: createdUsers.length,
        users: createdUsers,
      };
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new BusinessException({
          errorCode: 'EMAIL_ALREADY_EXISTS',
          statusCode: HttpStatus.CONFLICT,
          message:
            'พบอีเมลซ้ำในระบบระหว่างการบันทึก กรุณาอัปโหลดตรวจสอบใหม่อีกครั้ง',
        });
      }
      throw err;
    }
  }

  async getTemplateBuffer(): Promise<Buffer> {
    return this.excelParser.generateTemplateBuffer();
  }
}
