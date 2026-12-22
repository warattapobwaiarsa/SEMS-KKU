'use client';

import React, {
  useState,
  useRef,
  useEffect,
  useCallback,
  useSyncExternalStore,
  useMemo,
} from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { SelectOption } from './select';

const MAX_DROPDOWN_HEIGHT = 300;
const MIN_DROPDOWN_HEIGHT = 160;
const VIEWPORT_MARGIN = 12;
const GAP = 6;
const SEARCH_DEBOUNCE_MS = 300;
const DEFAULT_MAX_VISIBLE_CHIPS = 5;

export interface MultiSelectProps<T extends string | number> {
  id?: string;
  values: T[];
  onChange: (values: T[]) => void;
  options: SelectOption<T>[];
  /** Labels for selected values that may not be in `options` (e.g. remote search). */
  selectedOptions?: SelectOption<T>[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  error?: boolean;
  className?: string;
  loading?: boolean;
  loadingText?: string;
  /** Debounced search callback. When set, the caller filters `options`. */
  onSearchChange?: (search: string) => void;
  /** Total results for the current search; shows a count in the dropdown. */
  totalCount?: number;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  onClearAll?: () => void;
  maxVisibleChips?: number;
}

export function MultiSelect<T extends string | number>({
  id,
  values,
  onChange,
  options,
  selectedOptions: selectedOptionsProp,
  placeholder = 'เลือกรายการ...',
  searchPlaceholder = 'ค้นหารายการ...',
  emptyText = 'ไม่พบรายการที่ตรงกัน',
  disabled = false,
  error = false,
  className,
  loading = false,
  loadingText = 'กำลังโหลดรายการ...',
  onSearchChange,
  totalCount,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  onClearAll,
  maxVisibleChips = DEFAULT_MAX_VISIBLE_CHIPS,
}: MultiSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [chipsExpanded, setChipsExpanded] = useState(false);
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    placement: 'bottom' | 'top';
    maxHeight: number;
  }>({
    top: 0,
    left: 0,
    width: 280,
    placement: 'bottom',
    maxHeight: MAX_DROPDOWN_HEIGHT,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const onSearchChangeRef = useRef(onSearchChange);
  const isRemoteSearch = Boolean(onSearchChange);

  useEffect(() => {
    onSearchChangeRef.current = onSearchChange;
  });

  const selectedSet = useMemo(() => new Set(values), [values]);
  const derivedSelectedOptions = useMemo(
    () => options.filter((opt) => selectedSet.has(opt.value)),
    [options, selectedSet],
  );
  const selectedOptions = selectedOptionsProp ?? derivedSelectedOptions;

  const visibleChips = chipsExpanded
    ? selectedOptions
    : selectedOptions.slice(0, maxVisibleChips);
  const hiddenChipCount = selectedOptions.length - visibleChips.length;

  const filteredOptions = useMemo(() => {
    if (isRemoteSearch) return options;
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.sublabel && opt.sublabel.toLowerCase().includes(q)),
    );
  }, [options, search, isRemoteSearch]);

  // Debounce search text before notifying the caller.
  useEffect(() => {
    if (!isRemoteSearch) return;
    const timer = setTimeout(() => {
      onSearchChangeRef.current?.(search);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search, isRemoteSearch]);

  // Focus the search box when the dropdown opens.
  useEffect(() => {
    if (!isOpen) return;
    const frame = requestAnimationFrame(() => searchInputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [isOpen]);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = Math.max(
      0,
      window.innerHeight - rect.bottom - GAP - VIEWPORT_MARGIN,
    );
    const spaceAbove = Math.max(0, rect.top - GAP - VIEWPORT_MARGIN);
    const placement: 'bottom' | 'top' =
      spaceBelow >= MAX_DROPDOWN_HEIGHT || spaceBelow >= spaceAbove
        ? 'bottom'
        : 'top';
    const availableHeight = placement === 'bottom' ? spaceBelow : spaceAbove;
    const maxHeight = Math.max(
      MIN_DROPDOWN_HEIGHT,
      Math.min(MAX_DROPDOWN_HEIGHT, availableHeight),
    );
    const width = Math.min(
      Math.max(rect.width, 260),
      window.innerWidth - VIEWPORT_MARGIN * 2,
    );
    const left = Math.max(
      VIEWPORT_MARGIN,
      Math.min(rect.left, window.innerWidth - width - VIEWPORT_MARGIN),
    );

    setCoords({
      top: placement === 'bottom' ? rect.bottom + GAP : rect.top - GAP,
      left,
      width,
      placement,
      maxHeight,
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const handleScroll = (event: Event) => {
      // Do not reposition when the user scrolls inside the dropdown list itself.
      if (
        dropdownRef.current &&
        event.target instanceof Node &&
        dropdownRef.current.contains(event.target)
      ) {
        return;
      }
      updatePosition();
    };
    const handleResize = () => updatePosition();

    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [isOpen, updatePosition]);

  const closeDropdown = useCallback(() => {
    setIsOpen(false);
    setSearch('');
  }, []);

  const handleToggle = () => {
    if (disabled) return;
    if (isOpen) {
      closeDropdown();
      return;
    }
    updatePosition();
    setIsOpen(true);
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        triggerRef.current &&
        !triggerRef.current.contains(event.target as Node) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        closeDropdown();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeDropdown();
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, closeDropdown]);

  const toggleValue = (val: T) => {
    if (selectedSet.has(val)) {
      onChange(values.filter((v) => v !== val));
    } else {
      onChange([...values, val]);
    }
  };

  const showCountRow = totalCount !== undefined || selectedOptions.length > 0;

  const dropdownContent =
    mounted &&
    isOpen &&
    createPortal(
      <div
        ref={dropdownRef}
        style={{
          position: 'fixed',
          top: `${coords.top}px`,
          left: `${coords.left}px`,
          width: `${coords.width}px`,
          maxHeight: `${coords.maxHeight}px`,
          transform: coords.placement === 'top' ? 'translateY(-100%)' : 'none',
          zIndex: 9999,
        }}
        className={cn(
          'flex flex-col rounded-xl bg-white border border-slate-200/90 shadow-xl overflow-hidden animate-spring-pop',
          coords.placement === 'top' ? 'origin-bottom' : 'origin-top',
        )}
      >
        <div className="p-2 border-b border-slate-100 shrink-0 space-y-1.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full h-8 pl-8 pr-3 rounded-lg border border-slate-200 bg-slate-50/60 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary"
            />
          </div>
          {showCountRow && (
            <div className="flex items-center justify-between gap-2 px-0.5 text-[11px] text-slate-500">
              <span>
                {totalCount !== undefined && `พบ ${totalCount.toLocaleString('th-TH')} รายการ`}
                {totalCount !== undefined && selectedOptions.length > 0 && ' · '}
                {selectedOptions.length > 0 && `เลือกแล้ว ${selectedOptions.length} รายการ`}
              </span>
              {onClearAll && selectedOptions.length > 0 && !disabled && (
                <button
                  type="button"
                  onClick={onClearAll}
                  className="shrink-0 font-medium text-primary hover:underline cursor-pointer"
                >
                  ล้างทั้งหมด
                </button>
              )}
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1 max-h-60 overflow-y-auto overscroll-contain p-1.5 space-y-0.5">
          {loading ? (
            <div className="py-5 px-3 flex items-center justify-center gap-2 text-xs text-slate-400">
              <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-solid border-primary border-r-transparent" />
              <span>{loadingText}</span>
            </div>
          ) : filteredOptions.length === 0 ? (
            <div className="py-5 px-3 text-center text-xs text-slate-400">
              {emptyText}
            </div>
          ) : (
            filteredOptions.map((option) => {
              const isSelected = selectedSet.has(option.value);
              return (
                <button
                  key={String(option.value)}
                  type="button"
                  onClick={() => toggleValue(option.value)}
                  className={cn(
                    'w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left text-sm transition-colors cursor-pointer',
                    isSelected
                      ? 'bg-primary/10 text-primary font-semibold'
                      : 'text-slate-700 hover:bg-slate-50',
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={cn(
                        'w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors',
                        isSelected
                          ? 'bg-primary border-primary text-white'
                          : 'border-slate-300 bg-white',
                      )}
                    >
                      {isSelected && <Check className="w-3 h-3 stroke-[2.5]" />}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate">{option.label}</div>
                      {option.sublabel && (
                        <div className="text-xs text-slate-500 font-normal truncate">
                          {option.sublabel}
                        </div>
                      )}
                    </div>
                  </div>
                  {option.badge && (
                    <span className="shrink-0">{option.badge}</span>
                  )}
                </button>
              );
            })
          )}
        </div>

        {hasMore && onLoadMore && !loading && (
          <div className="p-1.5 border-t border-slate-100 shrink-0">
            <button
              type="button"
              onClick={onLoadMore}
              disabled={loadingMore}
              className="w-full h-8 rounded-lg inline-flex items-center justify-center gap-1.5 text-xs font-medium text-primary hover:bg-primary/5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loadingMore && (
                <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-solid border-primary border-r-transparent" />
              )}
              {loadingMore ? 'กำลังโหลด...' : 'โหลดเพิ่ม'}
            </button>
          </div>
        )}
      </div>,
      document.body,
    );

  return (
    <div className={cn('space-y-2', className)}>
      <button
        id={id}
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={handleToggle}
        className={cn(
          'w-full min-h-10 px-3.5 py-2 rounded-xl border bg-white text-sm text-left flex items-center justify-between gap-2 transition-all outline-none',
          'hover:border-slate-300 focus:ring-2 focus:ring-primary/15 focus:border-primary',
          error ? 'border-red-400 ring-1 ring-red-400/20' : 'border-slate-200',
          disabled ? 'opacity-50 cursor-not-allowed bg-slate-50' : 'cursor-pointer',
        )}
      >
        <span
          className={cn(
            'truncate',
            selectedOptions.length === 0
              ? 'text-slate-400'
              : 'text-slate-800 font-medium',
          )}
        >
          {selectedOptions.length === 0
            ? placeholder
            : `เลือกแล้ว ${selectedOptions.length} รายการ`}
        </span>
        <ChevronDown
          className={cn(
            'w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150',
            isOpen && 'rotate-180 text-primary',
          )}
        />
      </button>

      {selectedOptions.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {visibleChips.map((opt) => (
            <span
              key={String(opt.value)}
              title={opt.sublabel ? `${opt.label} (${opt.sublabel})` : opt.label}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-xs font-medium"
            >
              <span className="truncate max-w-[220px]">{opt.label}</span>
              {!disabled && (
                <button
                  type="button"
                  onClick={() => toggleValue(opt.value)}
                  className="text-slate-400 hover:text-red-600 cursor-pointer"
                  aria-label={`นำ ${opt.label} ออก`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </span>
          ))}
          {hiddenChipCount > 0 && (
            <button
              type="button"
              onClick={() => setChipsExpanded(true)}
              className="inline-flex items-center px-2.5 py-1 rounded-full bg-white text-primary border border-primary/30 text-xs font-medium hover:bg-primary/5 transition-colors cursor-pointer"
            >
              +{hiddenChipCount} รายการ
            </button>
          )}
          {chipsExpanded && selectedOptions.length > maxVisibleChips && (
            <button
              type="button"
              onClick={() => setChipsExpanded(false)}
              className="inline-flex items-center px-2.5 py-1 rounded-full bg-white text-slate-500 border border-slate-200 text-xs font-medium hover:bg-slate-50 transition-colors cursor-pointer"
            >
              ย่อรายการ
            </button>
          )}
        </div>
      )}

      {dropdownContent}
    </div>
  );
}
