'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  fetchCurrentUser,
  getSsoConfig,
  logoutSession,
} from '@/services/auth.service';
import type { SessionUser } from '@/types/auth';

interface AuthContextValue {
  user: SessionUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  setUser: (user: SessionUser | null) => void;
  refreshUser: () => Promise<SessionUser | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function mapErrorCodeToReason(errorCode?: string): string {
  if (errorCode === 'SESSION_REPLACED' || errorCode === 'SESSION_IDLE_TIMEOUT') {
    return 'session_expired';
  }
  if (errorCode === 'ACCOUNT_DEACTIVATED') {
    return 'deactivated';
  }
  return 'unauthorized';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = useCallback(async (): Promise<SessionUser | null> => {
    try {
      const current = await fetchCurrentUser();
      setUser(current);
      return current;
    } catch {
      setUser(null);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    // หน้า callback ยังไม่มี session ก่อนแลก code จึงต้องข้าม GET /auth/me
    // เพื่อไม่ให้ผลลัพธ์ null ไปทับ user ที่ callback เพิ่งตั้งค่า
    if (pathname.startsWith('/auth/callback/')) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    fetchCurrentUser()
      .then((current) => {
        if (!cancelled) setUser(current);
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleUnauthorized = (event: Event) => {
      const customEvent = event as CustomEvent<{ errorCode?: string }>;
      const reason = mapErrorCodeToReason(customEvent.detail?.errorCode);
      setUser(null);
      if (pathname !== '/login') {
        router.replace(`/login?reason=${reason}`);
      }
    };

    window.addEventListener('sems_auth_unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('sems_auth_unauthorized', handleUnauthorized);
    };
  }, [pathname, router]);

  const logout = useCallback(async () => {
    let logoutUrl: string | null = null;
    try {
      const ssoConfig = await getSsoConfig();
      logoutUrl = ssoConfig.logoutUrl;
    } catch {
      // Continue with local logout even if SSO config cannot be loaded
    }

    try {
      await logoutSession();
    } catch {
      // Clear local session state even if the server session already expired
    } finally {
      setUser(null);
      if (logoutUrl) {
        window.location.assign(logoutUrl);
      } else {
        router.replace('/login?reason=logged_out');
      }
    }
  }, [router]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: user !== null,
        setUser,
        refreshUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
