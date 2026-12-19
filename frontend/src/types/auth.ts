export type AuthRole = 'ADMIN' | 'EVALUATOR';

export interface SessionUser {
  id: number;
  email: string;
  name: string;
  role: AuthRole;
  serverTime: string;
  idleTimeoutSeconds: number;
}

export interface SsoCallbackPayload {
  code: string;
}

export interface SsoConfig {
  enabled: boolean;
  loginUrl: string | null;
  logoutUrl: string | null;
}
