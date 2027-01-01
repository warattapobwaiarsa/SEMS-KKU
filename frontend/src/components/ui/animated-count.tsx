'use client';

import React, { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

interface AnimatedCountProps {
  /** Number to show. */
  value: number;
  /** True while data is loading. First load shows a placeholder, later loads keep the last value. */
  loading?: boolean;
  className?: string;
  /** Tween time in ms when the value changes after the first load. */
  duration?: number;
}

/**
 * Number for filter tabs and counters.
 * - keeps a fixed minimum width and tabular digits, so tabs do not shift when the value changes
 * - shows a placeholder on first load (never a wrong 0)
 * - tweens smoothly to a new value on later updates
 */
export function AnimatedCount({
  value,
  loading = false,
  className,
  duration = 260,
}: AnimatedCountProps) {
  const [display, setDisplay] = useState(value);
  const [hasLoaded, setHasLoaded] = useState(!loading);
  const displayRef = useRef(value);
  const frameRef = useRef<number | null>(null);

  useEffect(() => {
    if (loading) return;

    const now = () =>
      typeof performance !== 'undefined' ? performance.now() : Date.now();

    // First real value: show it directly, no count-up from 0.
    if (!hasLoaded) {
      const id = requestAnimationFrame(() => {
        displayRef.current = value;
        setDisplay(value);
        setHasLoaded(true);
      });
      return () => cancelAnimationFrame(id);
    }

    const from = displayRef.current;
    if (from === value) return;

    const diff = value - from;
    const startedAt = now();

    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);

    const step = () => {
      const progress = Math.min(1, (now() - startedAt) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(from + diff * eased);
      displayRef.current = next;
      setDisplay(next);
      if (progress < 1) {
        frameRef.current = requestAnimationFrame(step);
      } else {
        frameRef.current = null;
      }
    };

    frameRef.current = requestAnimationFrame(step);

    return () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    };
  }, [value, loading, hasLoaded, duration]);

  const base = 'inline-flex items-center justify-center min-w-7 tabular-nums text-center';

  if (!hasLoaded) {
    return (
      <span
        aria-label="กำลังโหลดจำนวน"
        className={cn(base, 'animate-pulse opacity-60', className)}
      >
        {'\u2013'}
      </span>
    );
  }

  return <span className={cn(base, className)}>{display}</span>;
}
