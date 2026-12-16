export type AuthRole = 'ADMIN' | 'EVALUATOR';

export interface SessionUser {
  id: number;
  email: string;
  name: string;
  role: AuthRole;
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
