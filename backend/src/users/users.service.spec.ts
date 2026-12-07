import { HttpStatus } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UserExcelParserService } from './user-excel-parser.service';
import { UsersService } from './users.service';

describe('UsersService.update — self-deactivation & admin protection', () => {
  let service: UsersService;

  const userFindUniqueMock = jest.fn();
  const userCountMock = jest.fn();
  const userUpdateMock = jest.fn();
  const auditLogCreateMock = jest.fn();

  const mockPrisma = {
    user: {
      findUnique: userFindUniqueMock,
      count: userCountMock,
      update: userUpdateMock,
    },
    auditLog: {
      create: auditLogCreateMock,
    },
    $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({
        user: { update: userUpdateMock },
        auditLog: { create: auditLogCreateMock },
      }),
    ),
  } as unknown as PrismaService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new UsersService(mockPrisma, new UserExcelParserService());
  });

  it('rejects deactivating own account with 400 CANNOT_DEACTIVATE_SELF', async () => {
    userFindUniqueMock.mockResolvedValue({
      id: 1,
      email: 'admin@kku.ac.th',
      name: 'Admin',
      role: UserRole.ADMIN,
      isActive: true,
    });

    await expect(
      service.update(1, { isActive: false }, 1),
    ).rejects.toMatchObject({
      status: HttpStatus.BAD_REQUEST,
    });
    expect(userUpdateMock).not.toHaveBeenCalled();
  });

  it('rejects changing own role away from ADMIN', async () => {
    userFindUniqueMock.mockResolvedValue({
      id: 1,
      email: 'admin@kku.ac.th',
      name: 'Admin',
      role: UserRole.ADMIN,
      isActive: true,
    });

    await expect(
      service.update(1, { role: UserRole.EVALUATOR }, 1),
    ).rejects.toMatchObject({
      status: HttpStatus.BAD_REQUEST,
    });
    expect(userUpdateMock).not.toHaveBeenCalled();
  });

  it('rejects deactivating the last active ADMIN with 409 CONFLICT', async () => {
    userFindUniqueMock.mockResolvedValue({
      id: 1,
      email: 'admin@kku.ac.th',
      name: 'Admin',
      role: UserRole.ADMIN,
      isActive: true,
    });
    userCountMock.mockResolvedValue(0);

    await expect(
      service.update(1, { isActive: false }, 99),
    ).rejects.toMatchObject({
      status: HttpStatus.CONFLICT,
    });
    expect(userUpdateMock).not.toHaveBeenCalled();
  });

  it('allows deactivating an evaluator account', async () => {
    userFindUniqueMock.mockResolvedValue({
      id: 2,
      email: 'evaluator1@kku.ac.th',
      name: 'Evaluator 1',
      role: UserRole.EVALUATOR,
      isActive: true,
    });
    userUpdateMock.mockResolvedValue({
      id: 2,
      email: 'evaluator1@kku.ac.th',
      name: 'Evaluator 1',
      role: UserRole.EVALUATOR,
      isActive: false,
    });

    const updated = await service.update(2, { isActive: false }, 1);
    expect(updated.isActive).toBe(false);
    expect(userUpdateMock).toHaveBeenCalledTimes(1);
    expect(auditLogCreateMock).toHaveBeenCalledTimes(1);
  });
});

describe('UsersService.confirmImport — Excel import เฉพาะ EVALUATOR', () => {
  let service: UsersService;

  const transactionMock = jest.fn();
  const mockPrisma = {
    user: { findMany: jest.fn() },
    $transaction: transactionMock,
  } as unknown as PrismaService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new UsersService(mockPrisma, new UserExcelParserService());
  });

  it('ปฏิเสธเมื่อพยายามนำเข้าเป็น ADMIN', async () => {
    await expect(
      service.confirmImport({
        previewToken: 'any-token',
        defaultRole: UserRole.ADMIN,
      }),
    ).rejects.toMatchObject({ errorCode: 'IMPORT_ROLE_NOT_ALLOWED' });

    expect(transactionMock).not.toHaveBeenCalled();
  });

  it('ไม่บล็อก EVALUATOR และไปตรวจ preview token ต่อตามปกติ', async () => {
    await expect(
      service.confirmImport({
        previewToken: 'missing-token',
        defaultRole: UserRole.EVALUATOR,
      }),
    ).rejects.toMatchObject({ errorCode: 'PREVIEW_TOKEN_EXPIRED' });
  });
});
