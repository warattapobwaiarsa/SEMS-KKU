'use client';

import React from 'react';
import { ArrowDown, ArrowUp, Banknote, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';

export interface AmountOptionDraft {
  amount: number | '';
}

export interface AmountOptionsEditorProps {
  options: AmountOptionDraft[];
  disabled?: boolean;
  error?: string | null;
  onChange: (next: AmountOptionDraft[]) => void;
}

/**
 * ตรวจสอบความถูกต้องของตัวเลือกจำนวนเงินทุน:
 * - ต้องมีอย่างน้อย 1 ตัวเลือก
 * - จำนวนเงินต้องมากกว่า 0 บาท
 * - ห้ามมีจำนวนเงินซ้ำกันในรอบทุนเดียวกัน
 */
export function validateAmountOptions(options: AmountOptionDraft[]): string | null {
  if (!options || options.length === 0) {
    return 'กรุณากำหนดตัวเลือกจำนวนเงินทุนอย่างน้อย 1 รายการ';
  }

  const seen = new Set<number>();
  for (let i = 0; i < options.length; i++) {
    const raw = options[i].amount;
    if (raw === '' || raw === null || raw === undefined) {
      return `ตัวเลือกที่ ${i + 1}: กรุณาระบุจำนวนเงินทุน`;
    }
    const num = Number(raw);
    if (!Number.isFinite(num) || num <= 0) {
      return `ตัวเลือกที่ ${i + 1}: จำนวนเงินทุนต้องมากกว่า 0 บาท`;
    }
    const rounded = Number(num.toFixed(2));
    if (seen.has(rounded)) {
      return `จำนวนเงิน ${rounded.toLocaleString()} บาท ซ้ำกัน`;
    }
    seen.add(rounded);
  }

  return null;
}

export function AmountOptionsEditor({
  options,
  disabled = false,
  error,
  onChange,
}: AmountOptionsEditorProps) {
  const internalError = options.length > 0 ? validateAmountOptions(options) : null;
  const displayError = error || internalError;

  const handleAdd = () => {
    if (disabled) return;
    onChange([...options, { amount: '' }]);
  };

  const handleRemove = (index: number) => {
    if (disabled) return;
    onChange(options.filter((_, idx) => idx !== index));
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    if (disabled) return;
    const target = index + direction;
    if (target < 0 || target >= options.length) return;
    const next = [...options];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    onChange(next);
  };

  const handleAmountChange = (index: number, rawValue: string) => {
    if (disabled) return;
    const cleaned = rawValue.replace(/,/g, '').trim();
    if (cleaned === '') {
      onChange(
        options.map((opt, idx) => (idx === index ? { ...opt, amount: '' } : opt)),
      );
      return;
    }
    const parsed = Number(cleaned);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      onChange(
        options.map((opt, idx) => (idx === index ? { ...opt, amount: parsed } : opt)),
      );
    }
  };

  return (
    <div className="rounded-2xl border border-border/80 bg-muted/20 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
          <Banknote className="h-4 w-4 text-primary" />
          <span>ตัวเลือกจำนวนเงินทุนสำหรับ Dropdown ในหน้าจัดสรรทุน</span>
          <span className="font-normal text-muted-foreground">
            ({options.length} รายการ)
          </span>
        </div>
        {!disabled && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleAdd}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
          >
            เพิ่มจำนวนเงิน
          </Button>
        )}
      </div>

      {options.length === 0 ? (
        <Alert variant="warning" className="py-2.5 text-xs">
          ยังไม่ได้กำหนดตัวเลือกจำนวนเงินทุน กรุณากด &ldquo;เพิ่มจำนวนเงิน&rdquo; อย่างน้อย 1 รายการ
        </Alert>
      ) : (
        <div className="space-y-2">
          {options.map((opt, idx) => (
            <div
              key={idx}
              className="flex flex-wrap sm:flex-nowrap items-center gap-2 bg-background border border-border/80 rounded-xl p-2.5"
            >
              <span className="text-xs font-mono font-semibold text-muted-foreground w-7 text-center shrink-0">
                #{idx + 1}
              </span>

              <div className="relative flex-1 min-w-[180px]">
                <input
                  type="number"
                  min={1}
                  step="any"
                  disabled={disabled}
                  value={opt.amount === '' ? '' : opt.amount}
                  onChange={(e) => handleAmountChange(idx, e.target.value)}
                  onWheel={(e) => e.currentTarget.blur()}
                  placeholder="ระบุจำนวนเงิน เช่น 5000"
                  aria-label={`ตัวเลือกจำนวนเงินที่ ${idx + 1}`}
                  className="w-full px-3 py-2 pr-12 text-sm font-mono font-semibold bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary disabled:opacity-60"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                  บาท
                </span>
              </div>

              {!disabled && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleMove(idx, -1)}
                    disabled={idx === 0}
                    title="เลื่อนขึ้น"
                    className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed transition"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMove(idx, 1)}
                    disabled={idx === options.length - 1}
                    title="เลื่อนลง"
                    className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed transition"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemove(idx)}
                    title="ลบตัวเลือก"
                    className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {displayError && (
        <p className="text-xs text-destructive font-medium flex items-center gap-1.5">
          <span>•</span> {displayError}
        </p>
      )}
    </div>
  );
}
