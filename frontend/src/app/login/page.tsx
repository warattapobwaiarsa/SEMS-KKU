'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  GraduationCap,
  KeyRound,
  Lock,
  LogIn,
} from 'lucide-react';
import { useAuth } from '@/components/auth/auth-provider';
import { SYSTEM_CONFIG } from '@/config/navigation';
import { ERROR_MESSAGES } from '@/lib/error-messages';
import { getSsoConfig } from '@/services/auth.service';
import type { SsoConfig } from '@/types/auth';

interface BannerState {
  variant: 'error' | 'warning';
  title: string;
  message: string;
}

function getReasonBanner(reason: string | null): BannerState | null {
  if (reason === 'deactivated') {
    return {
      variant: 'error',
      title: 'เข้าสู่ระบบไม่สำเร็จ',
      message: ERROR_MESSAGES.ACCOUNT_DEACTIVATED,
    };
  }
  if (reason === 'not_found') {
    return {
      variant: 'error',
      title: 'ไม่พบบัญชีผู้ใช้',
      message: ERROR_MESSAGES.ACCOUNT_NOT_FOUND,
    };
  }
  if (reason === 'domain_not_allowed') {
    return {
      variant: 'error',
      title: 'เข้าสู่ระบบไม่สำเร็จ',
      message: ERROR_MESSAGES.SSO_EMAIL_NOT_ALLOWED,
    };
  }
  if (reason === 'not_configured') {
    return {
      variant: 'error',
      title: 'ระบบ SSO ยังไม่พร้อมใช้งาน',
      message: ERROR_MESSAGES.SSO_PROVIDER_NOT_CONFIGURED,
    };
  }
  if (reason === 'unavailable') {
    return {
      variant: 'error',
      title: 'เชื่อมต่อ KKU SSO ไม่ได้',
      message: ERROR_MESSAGES.SSO_UNAVAILABLE,
    };
  }
  if (reason === 'rate_limited') {
    return {
      variant: 'warning',
      title: 'กรุณารอสักครู่',
      message: ERROR_MESSAGES.RATE_LIMITED,
    };
  }
  if (reason === 'sso_error') {
    return {
      variant: 'error',
      title: 'เข้าสู่ระบบไม่สำเร็จ',
      message: ERROR_MESSAGES.SSO_AUTH_FAILED,
    };
  }
  if (reason === 'session_expired') {
    return {
      variant: 'warning',
      title: 'เซสชันสิ้นสุดแล้ว',
      message: ERROR_MESSAGES.SESSION_REPLACED,
    };
  }
  if (reason === 'logged_out') {
    return {
      variant: 'warning',
      title: 'ออกจากระบบเรียบร้อยแล้ว',
      message: 'คุณได้ออกจากระบบ SEMS-KKU และ KKU Single Sign-On เรียบร้อยแล้ว',
    };
  }
  if (reason === 'unauthorized') {
    return {
      variant: 'warning',
      title: 'กรุณาเข้าสู่ระบบ',
      message: ERROR_MESSAGES.UNAUTHORIZED,
    };
  }
  return null;
}

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isLoading } = useAuth();

  const reasonParam = searchParams.get('reason');
  const [ssoConfig, setSsoConfig] = useState<SsoConfig | null>(null);
  const [isConfigLoading, setIsConfigLoading] = useState(true);
  const banner = getReasonBanner(reasonParam);

  useEffect(() => {
    let cancelled = false;
    getSsoConfig()
      .then((config) => {
        if (!cancelled) setSsoConfig(config);
      })
      .catch(() => {
        if (!cancelled) {
          setSsoConfig({ enabled: false, loginUrl: null, logoutUrl: null });
        }
      })
      .finally(() => {
        if (!cancelled) setIsConfigLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isLoading && user) {
      const target =
        user.role === 'ADMIN'
          ? '/admin/scholarship-rounds'
          : '/evaluator/rounds';
      router.replace(target);
    }
  }, [isLoading, user, router]);

  const handleSsoLogin = () => {
    if (ssoConfig?.enabled && ssoConfig.loginUrl) {
      window.location.assign(ssoConfig.loginUrl);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col justify-between p-4 sm:p-8">
      {/* Top Header */}
      <header className="max-w-5xl mx-auto w-full flex items-center justify-between pb-5 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-linear-to-br from-blue-700 to-blue-900 text-white flex items-center justify-center font-bold text-xl shadow-xs border border-blue-800/40">
            <GraduationCap className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-bold text-xl text-slate-900 tracking-tight">
                {SYSTEM_CONFIG.name}
              </h1>
              <span className="px-2 py-0.5 rounded-full text-xs font-bold font-mono bg-orange-50 text-orange-800 border border-orange-200">
                KKU EN
              </span>
            </div>
            <p className="text-xs text-slate-500 hidden sm:block">
              {SYSTEM_CONFIG.fullName}
            </p>
          </div>
        </div>
        <div className="text-right text-xs text-slate-500 hidden sm:block">
          <span className="font-semibold text-slate-800 block">
            {SYSTEM_CONFIG.faculty}
          </span>
          <span>{SYSTEM_CONFIG.university}</span>
        </div>
      </header>

      {/* Center Login Card */}
      <main className="max-w-5xl mx-auto w-full my-8 flex items-center justify-center">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 border border-slate-200 text-slate-600">
              <Lock className="w-3.5 h-3.5 text-blue-700" />
              <span>เข้าสู่ระบบผู้ใช้งาน</span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              เข้าสู่ระบบ SEMS-KKU
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
              ระบบไม่เก็บรหัสผ่านของผู้ใช้งาน กรุณาเข้าสู่ระบบด้วยบัญชี KKU
              Single Sign-On (KKU SSO)
            </p>
          </div>

          {/* Alert Banner */}
          {banner && (
            <div
              role="alert"
              className={`rounded-xl p-3.5 border text-xs leading-relaxed flex items-start gap-2.5 ${
                banner.variant === 'error'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-0.5 min-w-0">
                <div className="font-semibold">{banner.title}</div>
                <div className="opacity-95">{banner.message}</div>
              </div>
            </div>
          )}

          {isConfigLoading ? (
            <div className="text-center text-sm text-slate-500 py-4">
              กำลังตรวจสอบระบบเข้าสู่ระบบ...
            </div>
          ) : ssoConfig?.enabled && ssoConfig.loginUrl ? (
            <button
              type="button"
              onClick={handleSsoLogin}
              className="w-full py-3 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 active:scale-[0.99] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs"
            >
              <LogIn className="w-4 h-4" />
              <span>เข้าสู่ระบบด้วย KKU SSO</span>
            </button>
          ) : (
            <div
              role="alert"
              className="rounded-xl p-3.5 border border-amber-200 bg-amber-50 text-amber-800 text-xs leading-relaxed flex items-start gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-0.5 min-w-0">
                <div className="font-semibold">ระบบ SSO ยังไม่พร้อมใช้งาน</div>
                <div className="opacity-95">
                  {ERROR_MESSAGES.SSO_PROVIDER_NOT_CONFIGURED}
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 justify-center text-xs text-slate-500">
            <KeyRound className="w-3.5 h-3.5 text-blue-700" />
            <span>ยืนยันตัวตนผ่านระบบบัญชีกลางของมหาวิทยาลัยขอนแก่น</span>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="max-w-5xl mx-auto w-full pt-5 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left text-xs text-slate-500">
        <p>
          ระบบบริหารจัดการการประเมินทุนการศึกษา (SEMS) — คณะวิศวกรรมศาสตร์
          มหาวิทยาลัยขอนแก่น
        </p>
        <span className="font-mono text-xs text-slate-400">
          SEMS-KKU Authentication
        </span>
      </footer>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
          กำลังโหลดหน้าเข้าสู่ระบบ...
        </div>
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}
