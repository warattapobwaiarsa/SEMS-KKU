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

export interface MultiSelectProps<T extends string | number> {
  id?: string;
  values: T[];
  onChange: (values: T[]) => void;
  options: SelectOption<T>[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  error?: boolean;
  className?: string;
}

export function MultiSelect<T extends string | number>({
  id,
  values,
  onChange,
  options,
  placeholder = 'เลือกรายการ...',
  searchPlaceholder = 'ค้นหารายการ...',
  emptyText = 'ไม่พบรายการที่ตรงกัน',
  disabled = false,
  error = false,
  className,
}: MultiSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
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
  }>({
    top: 0,
    left: 0,
    width: 280,
    placement: 'bottom',
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const selectedSet = useMemo(() => new Set(values), [values]);
  const selectedOptions = useMemo(
    () => options.filter((opt) => selectedSet.has(opt.value)),
    [options, selectedSet],
  );

  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.sublabel && opt.sublabel.toLowerCase().includes(q)),
    );
  }, [options, search]);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const dropdownHeight = 320;
    const spaceBelow = window.innerHeight - rect.bottom;
    const placement =
      spaceBelow < dropdownHeight && rect.top > dropdownHeight ? 'top' : 'bottom';

    setCoords({
      top:
        placement === 'bottom'
          ? rect.bottom + window.scrollY + 6
          : rect.top + window.scrollY - 6,
      left: rect.left + window.scrollX,
      width: rect.width,
      placement,
    });
  }, []);

  useEffect(() => {
    if (isOpen) {
      updatePosition();
      const handleScroll = () => updatePosition();
      const handleResize = () => setIsOpen(false);
      window.addEventListener('scroll', handleScroll, true);
      window.addEventListener('resize', handleResize);
      return () => {
        window.removeEventListener('scroll', handleScroll, true);
        window.removeEventListener('resize', handleResize);
      };
    }
  }, [isOpen, updatePosition]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        triggerRef.current &&
        !triggerRef.current.contains(event.target as Node) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const toggleValue = (val: T) => {
    if (selectedSet.has(val)) {
      onChange(values.filter((v) => v !== val));
    } else {
      onChange([...values, val]);
    }
  };

  const dropdownContent =
    mounted &&
    isOpen &&
    createPortal(
      <div
        ref={dropdownRef}
        style={{
          position: 'absolute',
          top: `${coords.top}px`,
          left: `${coords.left}px`,
          width: `${Math.max(coords.width, 260)}px`,
          transform: coords.placement === 'top' ? 'translateY(-100%)' : 'none',
          zIndex: 9999,
        }}
        className="rounded-xl bg-white border border-slate-200/90 shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        <div className="p-2 border-b border-slate-100">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full h-8 pl-8 pr-3 rounded-lg border border-slate-200 bg-slate-50/60 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary"
            />
          </div>
        </div>

        <div className="max-h-60 overflow-y-auto p-1.5 space-y-0.5">
          {filteredOptions.length === 0 ? (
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
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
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
          {selectedOptions.map((opt) => (
            <span
              key={String(opt.value)}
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
        </div>
      )}

      {dropdownContent}
    </div>
  );
}
