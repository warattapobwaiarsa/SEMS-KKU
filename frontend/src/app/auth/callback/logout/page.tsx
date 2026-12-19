'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function SsoLogoutCallbackPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/login?reason=logged_out');
  }, [router]);

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
      กำลังออกจากระบบ...
    </div>
  );
}
