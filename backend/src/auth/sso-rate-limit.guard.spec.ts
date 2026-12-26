import { ExecutionContext } from '@nestjs/common';
import { AppException } from '../common/exceptions/app.exception';
import { SsoRateLimitGuard } from './sso-rate-limit.guard';

interface RequestLike {
  ip?: string;
  headers?: Record<string, string | string[] | undefined>;
}

function createContext(request: RequestLike): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
}

function captureError(fn: () => unknown): unknown {
  try {
    fn();
    return undefined;
  } catch (error) {
    return error;
  }
}

function expectRateLimited(error: unknown): void {
  expect(error).toBeInstanceOf(AppException);
  expect(error).toMatchObject({
    errorCode: 'RATE_LIMITED',
    status: 429,
  });
}

describe('SsoRateLimitGuard', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('allows the first 30 requests and blocks the 31st with RATE_LIMITED (429)', () => {
    const guard = new SsoRateLimitGuard();
    const context = createContext({ ip: '10.0.0.1' });

    for (let i = 0; i < 30; i += 1) {
      expect(guard.canActivate(context)).toBe(true);
    }

    expectRateLimited(captureError(() => guard.canActivate(context)));
  });

  it('keeps separate buckets per request.ip', () => {
    const guard = new SsoRateLimitGuard();
    const first = createContext({ ip: '10.0.0.1' });
    const second = createContext({ ip: '10.0.0.2' });

    for (let i = 0; i < 30; i += 1) {
      guard.canActivate(first);
    }
    expectRateLimited(captureError(() => guard.canActivate(first)));
    expect(guard.canActivate(second)).toBe(true);
  });

  it('cannot bypass the limit by changing X-Forwarded-For when request.ip is the same', () => {
    const guard = new SsoRateLimitGuard();

    for (let i = 0; i < 30; i += 1) {
      expect(
        guard.canActivate(
          createContext({
            ip: '10.0.0.1',
            headers: { 'x-forwarded-for': `203.0.113.${i}` },
          }),
        ),
      ).toBe(true);
    }

    const error = captureError(() =>
      guard.canActivate(
        createContext({
          ip: '10.0.0.1',
          headers: { 'x-forwarded-for': '203.0.113.200' },
        }),
      ),
    );
    expectRateLimited(error);
  });

  it('resets the window after 60,000 ms', () => {
    const guard = new SsoRateLimitGuard();
    const context = createContext({ ip: '10.0.0.1' });

    for (let i = 0; i < 30; i += 1) {
      guard.canActivate(context);
    }
    expectRateLimited(captureError(() => guard.canActivate(context)));

    jest.advanceTimersByTime(60_000);
    expect(guard.canActivate(context)).toBe(true);
  });

  it('falls back to the unknown bucket when request.ip is undefined', () => {
    const guard = new SsoRateLimitGuard();
    const context = createContext({});

    for (let i = 0; i < 30; i += 1) {
      expect(guard.canActivate(context)).toBe(true);
    }
    expectRateLimited(captureError(() => guard.canActivate(context)));
    // A request with a real IP is not affected by the unknown bucket.
    expect(guard.canActivate(createContext({ ip: '10.0.0.9' }))).toBe(true);
  });
});
