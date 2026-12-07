'use client';

import React, { useEffect, useMemo, useState } from 'react';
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

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await fetchUsers({
          role: 'EVALUATOR',
          isActive: true,
          limit: 200,
        });
        if (active) {
          setEvaluators(res.data);
        }
      } catch {
        if (active) {
          setLoadError('ไม่สามารถโหลดรายชื่อผู้ประเมินได้');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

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
      {loadError && <p className="text-xs text-red-600">{loadError}</p>}
    </div>
  );
}
