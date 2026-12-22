'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { MultiSelect, type SelectOption } from '@/components/ui';
import { fetchUsers } from '@/services/users.service';
import type { UserItem } from '@/types/users';

export interface EvaluatorMultiSelectProps {
  id?: string;
  selectedIds: number[];
  onChange: (ids: number[]) => void;
  disabled?: boolean;
  error?: boolean;
  initialEvaluators?: Array<{ id: number; name: string; email: string }>;
}

export function EvaluatorMultiSelect({
  id,
  selectedIds,
  onChange,
  disabled = false,
  error = false,
  initialEvaluators = [],
}: EvaluatorMultiSelectProps) {
  const [evaluators, setEvaluators] = useState<UserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadEvaluators = useCallback(async (showSpinner = true) => {
    if (showSpinner) {
      setLoading(true);
    }
    setLoadError(null);
    try {
      const allEvaluators: UserItem[] = [];
      let page = 1;
      let totalPages = 1;

      do {
        const res = await fetchUsers({
          role: 'EVALUATOR',
          isActive: true,
          page,
          limit: 200,
        });
        allEvaluators.push(...res.data);
        totalPages = res.meta?.totalPages ?? 1;
        page += 1;
      } while (page <= totalPages);

      setEvaluators(allEvaluators);
    } catch {
      setLoadError('ไม่สามารถโหลดรายชื่อผู้ประเมินได้');
    } finally {
      if (showSpinner) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadEvaluators(true));
  }, [loadEvaluators]);

  useEffect(() => {
    const handleFocus = () => {
      void loadEvaluators(false);
    };
    window.addEventListener('focus', handleFocus);
    return () => {
      window.removeEventListener('focus', handleFocus);
    };
  }, [loadEvaluators]);

  const options = useMemo<SelectOption<number>[]>(() => {
    const map = new Map<number, SelectOption<number>>();
    for (const ev of evaluators) {
      map.set(ev.id, {
        value: ev.id,
        label: ev.name,
        sublabel: ev.email,
      });
    }
    for (const initEv of initialEvaluators) {
      if (!map.has(initEv.id)) {
        map.set(initEv.id, {
          value: initEv.id,
          label: initEv.name,
          sublabel: initEv.email,
        });
      }
    }
    return Array.from(map.values());
  }, [evaluators, initialEvaluators]);

  return (
    <div className="space-y-1.5">
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <MultiSelect<number>
            id={id}
            values={selectedIds}
            onChange={onChange}
            options={options}
            disabled={disabled || loading}
            error={error}
            placeholder={
              loading
                ? 'กำลังโหลดรายชื่อผู้ประเมิน...'
                : 'เลือกผู้ประเมินประจำรอบทุน...'
            }
            searchPlaceholder="ค้นหาด้วยชื่อ-นามสกุล หรืออีเมล..."
            emptyText="ไม่พบผู้ประเมินที่เปิดใช้งานอยู่ในระบบ"
          />
        </div>
        {!disabled && (
          <button
            type="button"
            onClick={() => void loadEvaluators(true)}
            disabled={loading}
            title="รีเฟรชรายชื่อผู้ประเมิน"
            aria-label="รีเฟรชรายชื่อผู้ประเมิน"
            className="h-10 w-10 shrink-0 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-primary hover:border-slate-300 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>
      {loadError && (
        <div className="flex items-center gap-2 text-xs text-red-600">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void loadEvaluators(true)}
            className="underline font-medium hover:text-red-700 cursor-pointer"
          >
            ลองใหม่
          </button>
        </div>
      )}
    </div>
  );
}
