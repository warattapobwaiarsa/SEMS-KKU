import { apiClient } from '@/lib/api-client';
import type { LoginPayload, SessionUser, SsoCallbackPayload } from '@/types/auth';

export async function loginWithPassword(
  payload: LoginPayload,
): Promise<SessionUser> {
  const res = await apiClient<{ data: SessionUser }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.data;
}

export async function loginWithSsoCallback(
  payload: SsoCallbackPayload,
): Promise<SessionUser> {
  const res = await apiClient<{ data: SessionUser }>('/auth/sso/callback', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.data;
}

export async function fetchCurrentUser(): Promise<SessionUser> {
  const res = await apiClient<{ data: SessionUser }>('/auth/me', {
    method: 'GET',
  });
  return res.data;
}

export async function logoutSession(): Promise<void> {
  await apiClient<{ data: { loggedOut: boolean } }>('/auth/logout', {
    method: 'POST',
  });
}
