'use client';

import React, { Suspense, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/auth/auth-provider';
import { ApiError } from '@/lib/api-client';
import { getSsoCallbackReason } from '@/lib/sso-callback-error';
import { loginWithSsoCallback } from '@/services/auth.service';

function SsoLoginCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setUser } = useAuth();
  const handledRef = useRef(false);

  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;

    const code = searchParams.get('code');
    if (!code) {
      router.replace('/login?reason=sso_error');
      return;
    }

    loginWithSsoCallback({ code })
      .then((sessionUser) => {
        setUser(sessionUser);
        const target =
          sessionUser.role === 'ADMIN'
            ? '/admin/scholarship-rounds'
            : '/evaluator/rounds';
        router.replace(target);
      })
      .catch((error: unknown) => {
        const reason =
          error instanceof ApiError
            ? getSsoCallbackReason(error.errorCode)
            : 'sso_error';
        router.replace(`/login?reason=${reason}`);
      });
  }, [router, searchParams, setUser]);

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
      กำลังยืนยันตัวตนกับ KKU Single Sign-On...
    </div>
  );
}

export default function SsoLoginCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
          กำลังยืนยันตัวตนกับ KKU Single Sign-On...
        </div>
      }
    >
      <SsoLoginCallbackContent />
    </Suspense>
  );
}
