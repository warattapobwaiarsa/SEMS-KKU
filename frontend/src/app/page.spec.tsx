import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen } from '@testing-library/react';
import HomePage from './page';
import type { SessionUser } from '@/types/auth';

const replaceMock = vi.fn();
let mockAuthState: { user: SessionUser | null; isLoading: boolean } = {
  user: null,
  isLoading: false,
};

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: replaceMock,
  }),
}));

vi.mock('@/components/auth/auth-provider', () => ({
  useAuth: () => mockAuthState,
}));

describe('HomePage Redirect', () => {
  beforeEach(() => {
    replaceMock.mockClear();
    mockAuthState = { user: null, isLoading: false };
  });

  it('redirects unauthenticated users to /login', () => {
    render(<HomePage />);
    expect(
      screen.getByText('กำลังตรวจสอบสถานะการเข้าสู่ระบบ...'),
    ).toBeInTheDocument();
    expect(replaceMock).toHaveBeenCalledWith('/login');
  });

  it('redirects ADMIN users to /admin/scholarship-rounds', () => {
    mockAuthState = {
      isLoading: false,
      user: {
        id: 1,
        email: 'admin@kku.ac.th',
        name: 'Admin',
        role: 'ADMIN',
        expiresAt: null,
        serverTime: '2026-12-07T08:00:00.000Z',
        idleTimeoutSeconds: 3600,
      },
    };
    render(<HomePage />);
    expect(replaceMock).toHaveBeenCalledWith('/admin/scholarship-rounds');
  });

  it('redirects EVALUATOR users to /evaluator/rounds', () => {
    mockAuthState = {
      isLoading: false,
      user: {
        id: 2,
        email: 'evaluator1@kku.ac.th',
        name: 'Evaluator',
        role: 'EVALUATOR',
        expiresAt: null,
        serverTime: '2026-12-07T08:00:00.000Z',
        idleTimeoutSeconds: 3600,
      },
    };
    render(<HomePage />);
    expect(replaceMock).toHaveBeenCalledWith('/evaluator/rounds');
  });
});
