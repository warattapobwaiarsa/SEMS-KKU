export type AuthRole = 'ADMIN' | 'EVALUATOR';

export interface SessionUser {
  id: number;
  email: string;
  name: string;
  role: AuthRole;
  expiresAt: string | null;
  serverTime: string;
  idleTimeoutSeconds: number;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface SsoCallbackPayload {
  email: string;
  code?: string;
  assertion?: string;
}
