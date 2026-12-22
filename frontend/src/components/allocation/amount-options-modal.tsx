'use client';

import React, { useState, useEffect } from 'react';
import { Banknote, X, AlertCircle } from 'lucide-react';
import type { AllocationAmountOption } from '@/types/allocation';
import {
  AmountOptionsEditor,
  validateAmountOptions,
  type AmountOptionDraft,
} from '@/components/rounds/amount-options-editor';

interface AmountOptionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (options: AllocationAmountOption[]) => Promise<void>;
  initialOptions: AllocationAmountOption[];
}

export function AmountOptionsModal({
  isOpen,
  onClose,
  onSave,
  initialOptions,
}: AmountOptionsModalProps) {
  const [drafts, setDrafts] = useState<AmountOptionDraft[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    void Promise.resolve().then(() => {
      setDrafts(
        initialOptions.length > 0
          ? initialOptions.map((o) => ({ amount: o.amount }))
          : [{ amount: '' }],
      );
      setError(null);
    });
  }, [isOpen, initialOptions]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validateAmountOptions(drafts);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const payload: AllocationAmountOption[] = drafts.map((d, idx) => ({
        amount: Number(d.amount),
        sortOrder: idx + 1,
      }));
      await onSave(payload);
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกตัวเลือกจำนวนเงินได้',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-card border border-border rounded-2xl shadow-xl w-full max-w-lg overflow-hidden animate-spring-pop">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-primary/10 text-primary">
              <Banknote className="w-4 h-4" />
            </div>
            <h3 className="font-bold text-sm text-foreground">
              กำหนดตัวเลือกจำนวนเงินทุน (Dropdown)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <AmountOptionsEditor
            options={drafts}
            onChange={(next) => {
              setDrafts(next);
              setError(null);
            }}
          />

          {error && (
            <div className="p-2.5 rounded-xl bg-destructive/10 border border-destructive/20 text-xs text-destructive flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 text-xs font-medium rounded-xl border border-border bg-background hover:bg-muted text-foreground transition"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition shadow-2xs disabled:opacity-50"
            >
              {saving ? 'กำลังบันทึก...' : 'บันทึกตัวเลือกเงินทุน'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
