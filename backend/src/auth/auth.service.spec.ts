import { User, UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

interface UserSessionUpsertArgs {
  where: { userId: number };
  update: { sessionId: string };
  create: { sessionId: string };
}

function createPrismaMock() {
  const tx = {
    userSession: {
      upsert: jest.fn<Promise<void>, [UserSessionUpsertArgs]>(),
    },
  };
  const prisma = {
    $transaction: jest.fn((callback: (transaction: typeof tx) => unknown) =>
      callback(tx),
    ),
    user: { findUnique: jest.fn() },
    userSession: { deleteMany: jest.fn() },
  };
  return { prisma, tx };
}

function jsonResponse(body: unknown) {
  return {
    ok: true,
    status: 200,
    json: () => Promise.resolve(body),
  };
}

const userBase: User = {
  id: 7,
  email: 'user@kku.ac.th',
  name: 'Test User',
  role: UserRole.EVALUATOR,
  isActive: true,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

function enableSsoEnv() {
  process.env.KKU_SSO_ENV = 'uat';
  process.env.KKU_SSO_APP_ID = 'test-app-id';
  process.env.KKU_SSO_CLIENT_ID = 'test-client-id';
  process.env.KKU_SSO_CLIENT_SECRET = 'test-client-secret';
  process.env.KKU_SSO_REDIRECT_URL =
    'https://sems-kku-phi.vercel.app/auth/callback/login';
}

describe('AuthService KKU SSO login', () => {
  const originalEnv = { ...process.env };
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    enableSsoEnv();
    fetchSpy = jest.spyOn(global, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
    process.env = { ...originalEnv };
  });

  it('returns disabled public config when SSO env is incomplete', () => {
    delete process.env.KKU_SSO_CLIENT_SECRET;
    const { prisma } = createPrismaMock();
    const service = new AuthService(prisma as unknown as PrismaService);

    expect(service.getSsoPublicConfig()).toEqual({
      enabled: false,
      loginUrl: null,
      logoutUrl: null,
    });
  });

  it('builds UAT login and logout URLs from config', () => {
    const { prisma } = createPrismaMock();
    const service = new AuthService(prisma as unknown as PrismaService);

    expect(service.getSsoPublicConfig()).toEqual({
      enabled: true,
      loginUrl: 'https://sso-uat-web.kku.ac.th/login?app=test-app-id',
      logoutUrl: 'https://sso-uat-web.kku.ac.th/logout?app=test-app-id',
    });
  });

  it('exchanges the code at KKU and creates a session for an active user', async () => {
    const { prisma, tx } = createPrismaMock();
    fetchSpy.mockResolvedValue(
      jsonResponse({
        ok: true,
        accessToken: 'token',
        email: 'user@kku.ac.th',
      }),
    );
    prisma.user.findUnique.mockResolvedValue(userBase);
    const service = new AuthService(prisma as unknown as PrismaService);

    const result = await service.loginWithSso({
      code: ' authorization-code ',
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      'https://sso-uat-api.kku.ac.th/auth.token',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: 'authorization-code',
          redirectUrl: process.env.KKU_SSO_REDIRECT_URL,
          clientId: 'test-client-id',
          clientSecret: 'test-client-secret',
        }),
      }),
    );
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { email: 'user@kku.ac.th' },
    });
    const upsertCall = tx.userSession.upsert.mock.calls[0]?.[0];
    expect(upsertCall).toMatchObject({
      where: { userId: 7 },
      update: { sessionId: result.sessionId },
      create: { sessionId: result.sessionId },
    });
    expect(result.sessionId).toMatch(/^[a-f0-9]{64}$/);
    expect(result.user.id).toBe(7);
  });

  it('uses production endpoints when KKU_SSO_ENV=production', async () => {
    process.env.KKU_SSO_ENV = 'production';
    const { prisma } = createPrismaMock();
    fetchSpy.mockResolvedValue(
      jsonResponse({ ok: true, email: 'user@kku.ac.th' }),
    );
    prisma.user.findUnique.mockResolvedValue(userBase);
    const service = new AuthService(prisma as unknown as PrismaService);

    await service.loginWithSso({ code: 'code' });

    expect(fetchSpy).toHaveBeenCalledWith(
      'https://ssonext-api.kku.ac.th/auth.token',
      expect.anything(),
    );
  });

  it('rejects when KKU returns ok=false without creating a session', async () => {
    const { prisma } = createPrismaMock();
    fetchSpy.mockResolvedValue(jsonResponse({ ok: false, error: 'AUTH0001' }));
    const service = new AuthService(prisma as unknown as PrismaService);

    await expect(
      service.loginWithSso({ code: 'bad-code' }),
    ).rejects.toMatchObject({ errorCode: 'SSO_AUTH_FAILED' });
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('reports SSO_UNAVAILABLE when KKU cannot be reached', async () => {
    const { prisma } = createPrismaMock();
    fetchSpy.mockRejectedValue(new Error('network down'));
    const service = new AuthService(prisma as unknown as PrismaService);

    await expect(service.loginWithSso({ code: 'code' })).rejects.toMatchObject({
      errorCode: 'SSO_UNAVAILABLE',
    });
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('rejects email outside KKU domains with SSO_EMAIL_NOT_ALLOWED', async () => {
    const { prisma } = createPrismaMock();
    fetchSpy.mockResolvedValue(
      jsonResponse({ ok: true, email: 'user@example.com' }),
    );
    const service = new AuthService(prisma as unknown as PrismaService);

    await expect(service.loginWithSso({ code: 'code' })).rejects.toMatchObject({
      errorCode: 'SSO_EMAIL_NOT_ALLOWED',
    });
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('rejects accounts that do not exist in SEMS with ACCOUNT_NOT_FOUND', async () => {
    const { prisma } = createPrismaMock();
    fetchSpy.mockResolvedValue(
      jsonResponse({ ok: true, email: 'user@kkumail.com' }),
    );
    prisma.user.findUnique.mockResolvedValue(null);
    const service = new AuthService(prisma as unknown as PrismaService);

    await expect(service.loginWithSso({ code: 'code' })).rejects.toMatchObject({
      errorCode: 'ACCOUNT_NOT_FOUND',
    });
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { email: 'user@kkumail.com' },
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects inactive accounts with ACCOUNT_DEACTIVATED', async () => {
    const { prisma } = createPrismaMock();
    fetchSpy.mockResolvedValue(
      jsonResponse({ ok: true, email: 'user@kku.ac.th' }),
    );
    prisma.user.findUnique.mockResolvedValue({ ...userBase, isActive: false });
    const service = new AuthService(prisma as unknown as PrismaService);

    await expect(service.loginWithSso({ code: 'code' })).rejects.toMatchObject({
      errorCode: 'ACCOUNT_DEACTIVATED',
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('keeps SSO unavailable until provider configuration exists', async () => {
    delete process.env.KKU_SSO_CLIENT_ID;
    const { prisma } = createPrismaMock();
    const service = new AuthService(prisma as unknown as PrismaService);

    await expect(
      service.loginWithSso({ code: 'authorization-code' }),
    ).rejects.toMatchObject({ errorCode: 'SSO_PROVIDER_NOT_CONFIGURED' });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });
});
