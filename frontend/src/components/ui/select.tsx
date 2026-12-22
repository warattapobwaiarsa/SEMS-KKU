'use client';

import React, { useState, useRef, useEffect, useCallback, useId, useSyncExternalStore, ReactNode, SelectHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

const MAX_DROPDOWN_HEIGHT = 288; // 18rem (max-h-72)
const MIN_DROPDOWN_HEIGHT = 96;
const VIEWPORT_MARGIN = 12;
const GAP = 6;

export interface SelectOption<T = string | number> {
  value: T;
  label: string;
  sublabel?: string;
  badge?: ReactNode;
  icon?: LucideIcon;
}

export interface CustomSelectProps<T = string | number> {
  id?: string;
  value: T;
  onChange: (value: T) => void;
  options: SelectOption<T>[];
  placeholder?: string;
  icon?: LucideIcon;
  className?: string;
  disabled?: boolean;
  error?: boolean;
  align?: 'left' | 'right';
  width?: string;
  wrapOptionLabel?: boolean;
}

export function CustomSelect<T extends string | number>({
  id,
  value,
  onChange,
  options,
  placeholder = 'เลือกรายการ...',
  icon: LeadingIcon,
  className,
  disabled = false,
  error = false,
  align = 'left',
  width,
  wrapOptionLabel = false,
}: CustomSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const listboxId = useId();
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    placement: 'bottom' | 'top';
    maxHeight: number;
  }>({
    top: 0,
    left: 0,
    width: 200,
    placement: 'bottom',
    maxHeight: MAX_DROPDOWN_HEIGHT,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);


  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const estimatedHeight = Math.min(options.length * 48 + 20, MAX_DROPDOWN_HEIGHT);
    const spaceBelow = Math.max(0, window.innerHeight - rect.bottom - GAP - VIEWPORT_MARGIN);
    const spaceAbove = Math.max(0, rect.top - GAP - VIEWPORT_MARGIN);
    // เลือกทิศทางที่เปิดได้พอดีกับข้อความ และถ้าไม่พอทั้งสองด้านให้เลือกด้านที่มีพื้นที่มากกว่า
    const placement: 'bottom' | 'top' =
      spaceBelow >= estimatedHeight || spaceBelow >= spaceAbove ? 'bottom' : 'top';
    const availableHeight = placement === 'bottom' ? spaceBelow : spaceAbove;
    const maxHeight = Math.max(
      MIN_DROPDOWN_HEIGHT,
      Math.min(MAX_DROPDOWN_HEIGHT, availableHeight),
    );

    const dropdownWidth = width ? parseInt(width) : Math.max(rect.width, 220);
    const calculatedLeft = align === 'right' ? rect.right - dropdownWidth : rect.left;

    setCoords({
      top: placement === 'bottom' ? rect.bottom + GAP : rect.top - GAP,
      left: Math.max(12, Math.min(calculatedLeft, window.innerWidth - dropdownWidth - 12)),
      width: dropdownWidth,
      placement,
      maxHeight,
    });
  }, [align, options.length, width]);

  const handleToggle = () => {
    if (disabled) return;
    if (!isOpen) {
      updatePosition();
    }
    setIsOpen(!isOpen);
  };

  // Close on click outside & window resize
  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (e: MouseEvent) => {
      if (
        triggerRef.current &&
        !triggerRef.current.contains(e.target as Node) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleScrollOrResize = () => {
      updatePosition();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [isOpen, updatePosition]);

  const selectedOption = options.find((opt) => opt.value === value);

  return (
    <div className={cn('relative inline-block', className)}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        disabled={disabled}
        onClick={handleToggle}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-invalid={error}
        title={selectedOption ? selectedOption.label : placeholder}
        className={cn(
          'w-full h-10 px-3.5 py-2 inline-flex items-center justify-between gap-2.5 rounded-xl border border-border/80 bg-background text-sm font-medium text-foreground transition-all select-none shadow-2xs cursor-pointer',
          'hover:border-primary/60 hover:bg-muted/30 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary',
          error && 'border-destructive bg-destructive/5 text-destructive ring-2 ring-destructive/20 hover:border-destructive focus:border-destructive focus:ring-destructive/20',
          disabled && 'opacity-50 cursor-not-allowed bg-muted/20 border-border/50',
          isOpen && !error && 'border-primary ring-2 ring-primary/20 bg-muted/20',
        )}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {LeadingIcon && <LeadingIcon className="h-4 w-4 text-muted-foreground shrink-0" />}
          {selectedOption ? (
            <span className="truncate min-w-0">{selectedOption.label}</span>
          ) : (
            <span className="text-muted-foreground truncate min-w-0">{placeholder}</span>
          )}
          {selectedOption?.badge && (
            <span className="shrink-0">{selectedOption.badge}</span>
          )}
        </div>
        <ChevronDown
          className={cn(
            'h-4 w-4 text-muted-foreground shrink-0 transition-transform duration-200',
            isOpen && 'rotate-180 text-primary',
          )}
        />
      </button>

      {/* Floating Dropdown Listbox with createPortal */}
      {isOpen && mounted && typeof document !== 'undefined' && createPortal(
        <div
          ref={dropdownRef}
          id={listboxId}
          role="listbox"
          style={{
            position: 'fixed',
            top: coords.placement === 'top' ? 'auto' : `${coords.top}px`,
            bottom: coords.placement === 'top' ? `${window.innerHeight - coords.top}px` : 'auto',
            left: `${coords.left}px`,
            width: `${coords.width}px`,
            maxHeight: `${coords.maxHeight}px`,
            zIndex: 9999,
          }}
          className={cn(
            'overflow-y-auto overscroll-contain rounded-2xl border border-border/90 bg-card p-1.5 shadow-2xl backdrop-blur-md animate-spring-pop ring-1 ring-slate-900/10',
            coords.placement === 'top' ? 'origin-bottom' : 'origin-top',
          )}
        >
          {options.map((option) => {
            const isSelected = option.value === value;
            const OptionIcon = option.icon;
            return (
              <div
                key={String(option.value)}
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(option.value);
                  setIsOpen(false);
                }}
                className={cn(
                  'flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-medium cursor-pointer transition-colors select-none',
                  isSelected
                    ? 'bg-primary/10 text-primary font-semibold'
                    : 'text-foreground hover:bg-muted/70',
                )}
              >
                <div className={cn('flex gap-2 min-w-0 flex-1', wrapOptionLabel ? 'items-start' : 'items-center')}>
                  {OptionIcon && <OptionIcon className="h-4 w-4 shrink-0 text-muted-foreground mt-0.5" />}
                  <div className={cn('min-w-0 flex-1', !wrapOptionLabel && 'truncate')}>
                    <span
                      className={cn(
                        'block',
                        wrapOptionLabel
                          ? 'whitespace-normal break-words leading-snug'
                          : 'truncate',
                      )}
                    >
                      {option.label}
                    </span>
                    {option.sublabel && (
                      <span
                        className={cn(
                          'text-xs text-muted-foreground block',
                          wrapOptionLabel
                            ? 'whitespace-normal break-words'
                            : 'truncate',
                        )}
                      >
                        {option.sublabel}
                      </span>
                    )}
                  </div>
                  {option.badge && (
                    <span className="shrink-0">{option.badge}</span>
                  )}
                </div>
                {isSelected && <Check className="h-4 w-4 text-primary shrink-0" />}
              </div>
            );
          })}
        </div>,
        document.body,
      )}
    </div>
  );
}

export interface NativeSelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  icon?: LucideIcon;
  wrapperClassName?: string;
}

export function Select({
  icon: Icon,
  className,
  wrapperClassName,
  children,
  ...props
}: NativeSelectProps) {
  return (
    <div className={cn('relative inline-flex items-center w-full', wrapperClassName)}>
      {Icon && (
        <Icon className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none shrink-0" />
      )}
      <select
        className={cn(
          'w-full h-10 pr-9 text-sm bg-background border border-border/80 rounded-xl text-foreground font-medium transition cursor-pointer appearance-none shadow-2xs',
          'focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary',
          Icon ? 'pl-10' : 'pl-3.5',
          props.disabled && 'opacity-50 cursor-not-allowed bg-muted/30',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none shrink-0" />
    </div>
  );
}
