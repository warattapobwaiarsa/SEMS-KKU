'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Lock,
  LogIn,
  Mail,
} from 'lucide-react';
import { useAuth } from '@/components/auth/auth-provider';
import { SYSTEM_CONFIG } from '@/config/navigation';
import { ApiError } from '@/lib/api-client';
import { ERROR_MESSAGES } from '@/lib/error-messages';
import { loginWithPassword } from '@/services/auth.service';

interface BannerState {
  variant: 'error' | 'warning';
  title: string;
  message: string;
}

function getReasonBanner(reason: string | null): BannerState | null {
  if (reason === 'deactivated' || reason === 'sso_error') {
    return {
      variant: 'error',
      title: 'เข้าสู่ระบบไม่สำเร็จ',
      message: ERROR_MESSAGES.ACCOUNT_DEACTIVATED,
    };
  }
  if (reason === 'session_expired') {
    return {
      variant: 'warning',
      title: 'เซสชันสิ้นสุดแล้ว',
      message: ERROR_MESSAGES.SESSION_REPLACED,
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
  const { user, isLoading, setUser } = useAuth();

  const reasonParam = searchParams.get('reason');
  const [actionBanner, setActionBanner] = useState<BannerState | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const ssoUrl = process.env.NEXT_PUBLIC_KKU_SSO_URL;
  const banner = actionBanner ?? getReasonBanner(reasonParam);

  useEffect(() => {
    if (!isLoading && user) {
      const target =
        user.role === 'ADMIN'
          ? '/admin/scholarship-rounds'
          : '/evaluator/rounds';
      router.replace(target);
    }
  }, [isLoading, user, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setActionBanner({
        variant: 'warning',
        title: 'ข้อมูลไม่ครบถ้วน',
        message: 'กรุณากรอกอีเมลและรหัสผ่านให้ครบถ้วน',
      });
      return;
    }

    setIsSubmitting(true);
    setActionBanner(null);
    try {
      const sessionUser = await loginWithPassword({
        email: trimmedEmail,
        password,
      });
      setUser(sessionUser);
      const target =
        sessionUser.role === 'ADMIN'
          ? '/admin/scholarship-rounds'
          : '/evaluator/rounds';
      router.replace(target);
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.message
          : ERROR_MESSAGES.INVALID_CREDENTIALS;
      setActionBanner({
        variant: 'error',
        title: 'เข้าสู่ระบบไม่สำเร็จ',
        message,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSsoRedirect = () => {
    if (ssoUrl) {
      window.location.assign(ssoUrl);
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
              กรอกอีเมลและรหัสผ่านของคุณเพื่อเข้าใช้งานระบบตามบทบาท (Admin / Evaluator)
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

          {/* Standard Email + Password Form */}
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold text-slate-700"
              >
                อีเมล
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@kku.ac.th"
                  className="w-full text-sm bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-3 py-2.5 text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-600 focus:bg-white transition-all"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-slate-700"
              >
                รหัสผ่าน
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="กรอกรหัสผ่าน"
                  className="w-full text-sm bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-10 py-2.5 text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-600 focus:bg-white transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 active:scale-[0.99] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs"
            >
              <LogIn className="w-4 h-4" />
              <span>{isSubmitting ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}</span>
            </button>
          </form>

          {/* Optional KKU SSO Button (แสดงเมื่อตั้งค่า NEXT_PUBLIC_KKU_SSO_URL) */}
          {ssoUrl && (
            <div className="pt-3 border-t border-slate-200 space-y-2.5">
              <button
                type="button"
                onClick={handleSsoRedirect}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 font-semibold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <KeyRound className="w-4 h-4 text-blue-700" />
                <span>เข้าสู่ระบบด้วย KKU SSO</span>
              </button>
            </div>
          )}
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
