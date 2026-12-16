'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { GraduationCap } from 'lucide-react';
import { useAuth } from '@/components/auth/auth-provider';

export default function HomePage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (isLoading) return;

    if (user) {
      const target =
        user.role === 'ADMIN'
          ? '/admin/scholarship-rounds'
          : '/evaluator/rounds';
      router.replace(target);
    } else {
      router.replace('/login');
    }
  }, [isLoading, user, router]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-600 flex flex-col items-center justify-center gap-3 p-4">
      <div className="w-12 h-12 rounded-xl bg-linear-to-br from-blue-700 to-blue-900 text-white flex items-center justify-center shadow-xs">
        <GraduationCap className="w-6 h-6" />
      </div>
      <p className="text-sm font-medium">กำลังตรวจสอบสถานะการเข้าสู่ระบบ...</p>
    </div>
  );
}
