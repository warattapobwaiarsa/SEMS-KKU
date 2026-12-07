import { ExecutionContext } from '@nestjs/common';
import { User, UserRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AppException } from '../exceptions/app.exception';
import { RequestWithSession, SessionAuthGuard } from './session-auth.guard';

const findUniqueSessionMock = jest.fn();
const deleteManySessionMock = jest.fn();
const updateSessionMock = jest.fn();

const mockPrismaService = {
  userSession: {
    findUnique: findUniqueSessionMock,
    deleteMany: deleteManySessionMock,
    update: updateSessionMock,
  },
} as unknown as PrismaService;

function createContext(cookie?: string): {
  context: ExecutionContext;
  request: RequestWithSession;
} {
  const request: RequestWithSession = {
    headers: cookie ? { cookie } : {},
  };
  const context = {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
  return { context, request };
}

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

describe('SessionAuthGuard', () => {
  let guard: SessionAuthGuard;

  beforeEach(() => {
    jest.clearAllMocks();
    guard = new SessionAuthGuard(mockPrismaService);
  });

  it('throws 401 UNAUTHORIZED when sems_session cookie is missing', async () => {
    const { context } = createContext();

    await expect(guard.canActivate(context)).rejects.toMatchObject({
      errorCode: 'UNAUTHORIZED',
    });
  });

  it('throws 401 SESSION_REPLACED when sessionId does not exist in DB', async () => {
    findUniqueSessionMock.mockResolvedValueOnce(null);
    const { context } = createContext('sems_session=old-token');

    await expect(guard.canActivate(context)).rejects.toMatchObject({
      errorCode: 'SESSION_REPLACED',
    });
  });

  it('throws 401 ACCOUNT_DEACTIVATED when user is inactive', async () => {
    findUniqueSessionMock.mockResolvedValueOnce({
      id: 1,
      sessionId: 'tok',
      lastActivityAt: new Date(),
      user: createMockUser({ isActive: false }),
    });
    const { context } = createContext('sems_session=tok');

    await expect(guard.canActivate(context)).rejects.toMatchObject({
      errorCode: 'ACCOUNT_DEACTIVATED',
    });
  });

  it('throws 401 SESSION_IDLE_TIMEOUT and deletes session after 60 minutes of inactivity', async () => {
    const expiredDate = new Date(Date.now() - 3601 * 1000);
    findUniqueSessionMock.mockResolvedValueOnce({
      id: 1,
      sessionId: 'expired-tok',
      lastActivityAt: expiredDate,
      user: createMockUser(),
    });
    deleteManySessionMock.mockResolvedValueOnce({ count: 1 });

    const { context } = createContext('sems_session=expired-tok');

    let caught: unknown;
    try {
      await guard.canActivate(context);
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(AppException);
    expect((caught as AppException).errorCode).toBe('SESSION_IDLE_TIMEOUT');
    expect(deleteManySessionMock).toHaveBeenCalledWith({
      where: { sessionId: 'expired-tok' },
    });
  });

  it('attaches user and sessionId on valid active session', async () => {
    const recentDate = new Date(Date.now() - 30_000);
    const mockUser = createMockUser();
    findUniqueSessionMock.mockResolvedValueOnce({
      id: 5,
      sessionId: 'valid-tok',
      lastActivityAt: recentDate,
      user: mockUser,
    });
    updateSessionMock.mockResolvedValueOnce({ id: 5 });

    const { context, request } = createContext('sems_session=valid-tok');
    const result = await guard.canActivate(context);

    expect(result).toBe(true);
    expect(request.user).toEqual(mockUser);
    expect(request.sessionId).toBe('valid-tok');
    expect(updateSessionMock).toHaveBeenCalledTimes(1);
  });
});
