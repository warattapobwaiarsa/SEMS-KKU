import { User, UserRole } from '@prisma/client';
import { hashPassword } from '../common/crypto.util';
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

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.NODE_ENV = 'test';
    service = new AuthService(mockPrismaService);
  });

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
  });

  it('rejects SSO login while the KKU SSO provider is not configured', async () => {
    await expect(
      service.loginWithSso({ email: 'admin@kku.ac.th', code: 'dummy-code' }),
    ).rejects.toMatchObject({ errorCode: 'SSO_PROVIDER_NOT_CONFIGURED' });
    expect(findUniqueUserMock).not.toHaveBeenCalled();
    expect(upsertSessionMock).not.toHaveBeenCalled();
  });

  it('deletes session on logout', async () => {
    deleteManySessionMock.mockResolvedValueOnce({ count: 1 });
    await service.logout(2, 'abc');
    expect(deleteManySessionMock).toHaveBeenCalledWith({
      where: { userId: 2, sessionId: 'abc' },
    });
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
