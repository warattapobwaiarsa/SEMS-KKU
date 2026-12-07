import { User, UserRole } from '@prisma/client';
import { hashPassword } from '../common/crypto.util';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

const findUniqueUserMock = jest.fn();
const upsertSessionMock = jest.fn();
const deleteManySessionMock = jest.fn();

const mockPrismaService = {
  user: { findUnique: findUniqueUserMock },
  userSession: { deleteMany: deleteManySessionMock },
  $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) =>
    cb({
      userSession: { upsert: upsertSessionMock },
    }),
  ),
} as unknown as PrismaService;

function createMockUser(overrides: Partial<User> = {}): User {
  return {
    id: 1,
    email: 'admin@kku.ac.th',
    name: 'Admin User',
    passwordHash: null,
    role: UserRole.ADMIN,
    isActive: true,
    expiresAt: null,
    createdAt: new Date('2026-10-01T00:00:00.000Z'),
    updatedAt: new Date('2026-10-01T00:00:00.000Z'),
    ...overrides,
  };
}

describe('AuthService', () => {
  let service: AuthService;
  const originalNodeEnv = process.env.NODE_ENV;
  const originalAllowMockAuth = process.env.ALLOW_MOCK_AUTH;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.NODE_ENV = 'test';
    process.env.ALLOW_MOCK_AUTH = 'true';
    service = new AuthService(mockPrismaService);
  });

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    if (originalAllowMockAuth === undefined) {
      delete process.env.ALLOW_MOCK_AUTH;
    } else {
      process.env.ALLOW_MOCK_AUTH = originalAllowMockAuth;
    }
  });

  it('rejects non-KKU email domains with ACCOUNT_DEACTIVATED', async () => {
    await expect(
      service.loginWithSso({ email: 'user@gmail.com' }),
    ).rejects.toMatchObject({
      errorCode: 'ACCOUNT_DEACTIVATED',
    });
    expect(findUniqueUserMock).not.toHaveBeenCalled();
  });

  it('rejects unknown or deactivated users with ACCOUNT_DEACTIVATED', async () => {
    findUniqueUserMock.mockResolvedValueOnce(null);
    await expect(
      service.loginWithSso({ email: 'unknown@kku.ac.th' }),
    ).rejects.toMatchObject({ errorCode: 'ACCOUNT_DEACTIVATED' });

    findUniqueUserMock.mockResolvedValueOnce(
      createMockUser({ isActive: false }),
    );
    await expect(
      service.loginWithSso({ email: 'admin@kku.ac.th' }),
    ).rejects.toMatchObject({ errorCode: 'ACCOUNT_DEACTIVATED' });
  });

  it('creates/replaces UserSession on valid KKU SSO login and returns SessionUserDto', async () => {
    const activeUser = createMockUser({
      id: 2,
      email: 'evaluator1@kkumail.com',
      role: UserRole.EVALUATOR,
    });
    findUniqueUserMock.mockResolvedValueOnce(activeUser);
    upsertSessionMock.mockResolvedValueOnce({ id: 10 });

    const result = await service.loginWithSso({
      email: '  Evaluator1@kkumail.com ',
    });

    expect(findUniqueUserMock).toHaveBeenCalledWith({
      where: { email: 'evaluator1@kkumail.com' },
    });
    expect(upsertSessionMock).toHaveBeenCalledTimes(1);
    expect(result.sessionId).toHaveLength(64);
    expect(result.user.id).toBe(2);
    expect(result.user.role).toBe(UserRole.EVALUATOR);
    expect(result.user.idleTimeoutSeconds).toBe(3600);
    expect(typeof result.user.serverTime).toBe('string');
  });

  it('deletes session on logout', async () => {
    deleteManySessionMock.mockResolvedValueOnce({ count: 1 });
    await service.logout(2, 'abc');
    expect(deleteManySessionMock).toHaveBeenCalledWith({
      where: { userId: 2, sessionId: 'abc' },
    });
  });

  it('requires SSO verification in production when ALLOW_MOCK_AUTH is not true', async () => {
    process.env.NODE_ENV = 'production';
    delete process.env.ALLOW_MOCK_AUTH;

    await expect(
      service.loginWithSso({ email: 'admin@kku.ac.th' }),
    ).rejects.toBeInstanceOf(AppException);
  });

  it('authenticates valid email + password and creates UserSession', async () => {
    const passwordHash = await hashPassword('Sems@2026!');
    const activeUser = createMockUser({ passwordHash });
    findUniqueUserMock.mockResolvedValueOnce(activeUser);
    upsertSessionMock.mockResolvedValueOnce({ id: 11 });

    const result = await service.loginWithPassword({
      email: 'ADMIN@kku.ac.th',
      password: 'Sems@2026!',
    });

    expect(findUniqueUserMock).toHaveBeenCalledWith({
      where: { email: 'admin@kku.ac.th' },
    });
    expect(result.sessionId).toHaveLength(64);
    expect(result.user.email).toBe('admin@kku.ac.th');
  });

  it('rejects wrong password with INVALID_CREDENTIALS', async () => {
    const passwordHash = await hashPassword('Sems@2026!');
    findUniqueUserMock.mockResolvedValueOnce(createMockUser({ passwordHash }));

    await expect(
      service.loginWithPassword({
        email: 'admin@kku.ac.th',
        password: 'wrong-password',
      }),
    ).rejects.toMatchObject({ errorCode: 'INVALID_CREDENTIALS' });
  });

  it('rejects inactive user with ACCOUNT_DEACTIVATED even when password matches', async () => {
    const passwordHash = await hashPassword('Sems@2026!');
    findUniqueUserMock.mockResolvedValueOnce(
      createMockUser({ passwordHash, isActive: false }),
    );

    await expect(
      service.loginWithPassword({
        email: 'admin@kku.ac.th',
        password: 'Sems@2026!',
      }),
    ).rejects.toMatchObject({ errorCode: 'ACCOUNT_DEACTIVATED' });
  });
});
