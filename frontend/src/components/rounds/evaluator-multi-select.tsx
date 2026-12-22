'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { MultiSelect, type SelectOption } from '@/components/ui';
import { fetchUsers } from '@/services/users.service';

const PAGE_SIZE = 20;

interface EvaluatorUser {
  id: number;
  name: string;
  email: string;
}

function toOption(user: EvaluatorUser): SelectOption<number> {
  return { value: user.id, label: user.name, sublabel: user.email };
}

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
  const [options, setOptions] = useState<SelectOption<number>[]>([]);
  const [knownOptions, setKnownOptions] = useState<Map<number, SelectOption<number>>>(
    () => new Map(initialEvaluators.map((ev) => [ev.id, toOption(ev)])),
  );
  const [query, setQuery] = useState('');
  const [totalCount, setTotalCount] = useState<number | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const requestSeq = useRef(0);
  const queryRef = useRef('');

  const fetchPage = useCallback(
    async (search: string, pageNum: number, append: boolean) => {
      const seq = requestSeq.current + 1;
      requestSeq.current = seq;
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        setLoadingMore(false);
      }
      setLoadError(null);
      try {
        const res = await fetchUsers({
          role: 'EVALUATOR',
          isActive: true,
          search: search || undefined,
          page: pageNum,
          limit: PAGE_SIZE,
        });
        if (seq !== requestSeq.current) return;

        const nextOptions = res.data.map(toOption);
        setKnownOptions((prev) => {
          const next = new Map(prev);
          for (const opt of nextOptions) {
            next.set(opt.value, opt);
          }
          return next;
        });
        setOptions((prev) => {
          if (!append) return nextOptions;
          const seen = new Set(prev.map((opt) => opt.value));
          return [...prev, ...nextOptions.filter((opt) => !seen.has(opt.value))];
        });
        setTotalCount(res.meta?.total ?? nextOptions.length);
        setPage(pageNum);
        setHasMore(pageNum < (res.meta?.totalPages ?? 1));
      } catch {
        if (seq !== requestSeq.current) return;
        setLoadError('ไม่สามารถโหลดรายชื่อผู้ประเมินได้');
      } finally {
        if (seq === requestSeq.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    void Promise.resolve().then(() => fetchPage('', 1, false));
  }, [fetchPage]);

  const handleSearchChange = useCallback(
    (next: string) => {
      const q = next.trim();
      if (q === queryRef.current) return;
      queryRef.current = q;
      setQuery(q);
      void fetchPage(q, 1, false);
    },
    [fetchPage],
  );

  const handleRefresh = useCallback(() => {
    void fetchPage(queryRef.current, 1, false);
  }, [fetchPage]);

  const handleLoadMore = useCallback(() => {
    if (loading || loadingMore || !hasMore) return;
    void fetchPage(queryRef.current, page + 1, true);
  }, [fetchPage, hasMore, loading, loadingMore, page]);

  const selectedOptions = useMemo(() => {
    // Fall back to the assigned evaluators so labels stay visible even when they
    // are not in the current search results.
    const initialMap = new Map(
      initialEvaluators.map((ev) => [ev.id, toOption(ev)]),
    );
    return selectedIds
      .map((sid) => knownOptions.get(sid) ?? initialMap.get(sid))
      .filter((opt): opt is SelectOption<number> => Boolean(opt));
  }, [selectedIds, knownOptions, initialEvaluators]);

  return (
    <div className="space-y-1.5">
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <MultiSelect<number>
            id={id}
            values={selectedIds}
            onChange={onChange}
            options={options}
            selectedOptions={selectedOptions}
            disabled={disabled}
            error={error}
            loading={loading}
            loadingText="กำลังค้นหารายชื่อผู้ประเมิน..."
            placeholder={
              loading && options.length === 0
                ? 'กำลังโหลดรายชื่อผู้ประเมิน...'
                : 'เลือกผู้ประเมินประจำรอบทุน...'
            }
            searchPlaceholder="ค้นหาด้วยชื่อ-นามสกุล หรืออีเมล..."
            emptyText={
              query
                ? 'ไม่พบผู้ประเมินที่ตรงกับคำค้นหา'
                : 'ไม่พบผู้ประเมินที่เปิดใช้งานอยู่ในระบบ'
            }
            onSearchChange={handleSearchChange}
            totalCount={totalCount}
            hasMore={hasMore}
            loadingMore={loadingMore}
            onLoadMore={handleLoadMore}
            onClearAll={() => onChange([])}
          />
        </div>
        {!disabled && (
          <button
            type="button"
            onClick={handleRefresh}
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
            onClick={handleRefresh}
            className="underline font-medium hover:text-red-700 cursor-pointer"
          >
            ลองใหม่
          </button>
        </div>
      )}
    </div>
  );
}
