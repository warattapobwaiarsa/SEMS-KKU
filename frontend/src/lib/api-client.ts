import { config } from './config';
import { formatErrorMessage } from './error-messages';
import { getAdminId, getEvaluatorId } from './mock-evaluator';

export class ApiError extends Error {
  public readonly statusCode?: number;
  public readonly errorCode?: string;
  public readonly params?: Record<string, unknown>;

  constructor(message: string, statusCode?: number, errorCode?: string, params?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.params = params;
  }
}

export async function apiClient<T>(
  endpoint: string,
  options: RequestInit = {},
  retries = 2,
  retryDelayMs = 1500,
): Promise<T> {
  const url = endpoint.startsWith('http') ? endpoint : `${config.apiUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'XMLHttpRequest');
  }

  // Auto-inject Mock Auth Identity (X-User-Id) เฉพาะเมื่อเปิดโหมด Mock Auth ในสภาพแวดล้อมพัฒนา
  const allowMockAuth = process.env.NEXT_PUBLIC_ALLOW_MOCK_AUTH === 'true';
  if (allowMockAuth && !headers.has('X-User-Id') && !headers.has('x-user-id')) {
    const roleHeader = headers.get('x-user-role');
    if (roleHeader === 'ADMIN') {
      headers.set('X-User-Id', getAdminId());
    } else if (roleHeader === 'EVALUATOR') {
      headers.set('X-User-Id', getEvaluatorId());
    } else if (typeof window !== 'undefined') {
      const isAdminRoute = window.location.pathname.startsWith('/admin');
      headers.set('X-User-Id', isAdminRoute ? getAdminId() : getEvaluatorId());
    }
  }

  // ป้องกัน Header Spoofing และ CORS Preflight Block โดยลบ legacy role headers ออกเสมอ
  headers.delete('x-user-role');
  headers.delete('X-User-Role');

  const method = (options.method || 'GET').toUpperCase();
  const isIdempotent = method === 'GET' || method === 'HEAD';

  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      credentials: options.credentials ?? 'include',
      headers,
    });
  } catch (networkError) {
    if (isIdempotent && retries > 0) {
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
      return apiClient<T>(endpoint, options, retries - 1, retryDelayMs * 1.5);
    }
    if (networkError instanceof ApiError) {
      throw networkError;
    }
    const message = networkError instanceof Error ? networkError.message : 'Failed to fetch';
    throw new ApiError(
      `ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ Backend ได้ (${message}) กรุณาตรวจสอบว่าเซิร์ฟเวอร์ (พอร์ต 4000) กำลังทำงานอยู่`,
      0,
      'NETWORK_ERROR',
      { originalError: message, url },
    );
  }

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    if (
      res.status === 401 &&
      typeof window !== 'undefined' &&
      !endpoint.startsWith('/auth/sso/callback') &&
      !endpoint.startsWith('/auth/me')
    ) {
      window.dispatchEvent(
        new CustomEvent('sems_auth_unauthorized', {
          detail: { errorCode: errorData.errorCode },
        }),
      );
    }
    const message = formatErrorMessage(
      errorData.errorCode,
      errorData.params,
      errorData.message || `คำขอไม่สำเร็จ (HTTP ${res.status})`,
    );
    throw new ApiError(message, res.status, errorData.errorCode, errorData.params);
  }

  return res.json() as Promise<T>;
}
