import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import LoginPage from './page';
import * as authService from '@/services/auth.service';

const replaceMock = vi.fn();
let mockReason: string | null = null;
const setUserMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: replaceMock,
  }),
  useSearchParams: () => ({
    get: (key: string) => (key === 'reason' ? mockReason : null),
  }),
}));

vi.mock('@/components/auth/auth-provider', () => ({
  useAuth: () => ({
    user: null,
    isLoading: false,
    isAuthenticated: false,
    setUser: setUserMock,
    refreshUser: vi.fn(),
    logout: vi.fn(),
  }),
}));

describe('LoginPage', () => {
  beforeEach(() => {
    mockReason = null;
    replaceMock.mockClear();
    setUserMock.mockClear();
    vi.restoreAllMocks();
  });

  it('renders SEMS-KKU login heading, email and password inputs, and submit button', () => {
    render(<LoginPage />);

    expect(screen.getByText('เข้าสู่ระบบ SEMS-KKU')).toBeInTheDocument();
    expect(screen.getByLabelText('อีเมล')).toBeInTheDocument();
    expect(screen.getByLabelText('รหัสผ่าน')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'เข้าสู่ระบบ' }),
    ).toBeInTheDocument();
  });

  it('displays MSG-01 banner when reason=deactivated', () => {
    mockReason = 'deactivated';
    render(<LoginPage />);

    expect(screen.getByRole('alert')).toHaveTextContent(
      'ไม่สามารถเข้าสู่ระบบได้ บัญชีไม่ได้รับสิทธิ์หรือถูกปิดการใช้งาน',
    );
  });

  it('displays MSG-28 banner when reason=session_expired', () => {
    mockReason = 'session_expired';
    render(<LoginPage />);

    expect(screen.getByRole('alert')).toHaveTextContent(
      'เซสชันสิ้นสุดหรือมีการเข้าใช้งานจากเครื่องอื่น ข้อมูลที่บันทึกอัตโนมัติไว้แล้วยังคงอยู่',
    );
  });

  it('submits email and password and redirects Admin to /admin/scholarship-rounds', async () => {
    const loginSpy = vi
      .spyOn(authService, 'loginWithPassword')
      .mockResolvedValueOnce({
        id: 1,
        email: 'admin@kku.ac.th',
        name: 'Admin User',
        role: 'ADMIN',
        expiresAt: null,
        serverTime: '2026-12-07T08:00:00.000Z',
        idleTimeoutSeconds: 3600,
      });

    render(<LoginPage />);

    fireEvent.change(screen.getByLabelText('อีเมล'), {
      target: { value: 'admin@kku.ac.th' },
    });
    fireEvent.change(screen.getByLabelText('รหัสผ่าน'), {
      target: { value: 'Sems@2026!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'เข้าสู่ระบบ' }));

    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalledWith({
        email: 'admin@kku.ac.th',
        password: 'Sems@2026!',
      });
      expect(setUserMock).toHaveBeenCalledTimes(1);
      expect(replaceMock).toHaveBeenCalledWith('/admin/scholarship-rounds');
    });
  });
});
