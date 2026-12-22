/**
 * หน้าต่างกำหนด/แก้ไขงบประมาณรวมและจำนวนทุนสูงสุดของรอบทุน (Set / Edit Budget & Quota Modal)
 */
'use client';

import React, { useState, useEffect } from 'react';
import { Wallet, X, AlertCircle } from 'lucide-react';

interface SetBudgetModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (budget: number, maxRecipients?: number) => Promise<void>;
  currentBudget?: number;
  currentMaxRecipients?: number | null;
  minAllowedBudget?: number;
  minAllowedRecipients?: number;
  isEditing?: boolean;
}

export function SetBudgetModal({
  isOpen,
  onClose,
  onConfirm,
  currentBudget = 0,
  currentMaxRecipients = null,
  minAllowedBudget = 0,
  minAllowedRecipients = 0,
  isEditing = false,
}: SetBudgetModalProps) {
  const [budgetStr, setBudgetStr] = useState<string>(
    currentBudget > 0 ? currentBudget.toLocaleString() : '',
  );
  const [maxRecipientsStr, setMaxRecipientsStr] = useState<string>(
    currentMaxRecipients !== null && currentMaxRecipients !== undefined
      ? String(currentMaxRecipients)
      : '',
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    void Promise.resolve().then(() => {
      setBudgetStr(currentBudget >= 0 ? currentBudget.toLocaleString() : '');
      setMaxRecipientsStr(
        currentMaxRecipients !== null && currentMaxRecipients !== undefined
          ? String(currentMaxRecipients)
          : '',
      );
      setError(null);
    });
  }, [isOpen, currentBudget, currentMaxRecipients]);

  if (!isOpen) return null;

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/,/g, '').trim();
    if (raw === '') {
      setBudgetStr('');
      setError(null);
      return;
    }
    const num = parseFloat(raw);
    if (!isNaN(num) && num >= 0) {
      setBudgetStr(num.toLocaleString());
      setError(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = budgetStr.replace(/,/g, '').trim();
    const num = parseFloat(raw);

    if (isNaN(num) || num < 0) {
      setError('กรุณาระบุยอดงบประมาณที่ถูกต้อง (0 บาทขึ้นไป)');
      return;
    }
    if (num < minAllowedBudget) {
      setError(
        `งบประมาณรวมต้องไม่น้อยกว่ายอดเงินที่จัดสรรไปแล้ว (${minAllowedBudget.toLocaleString()} บาท)`,
      );
      return;
    }

    let parsedMax: number | undefined = undefined;
    if (maxRecipientsStr.trim() !== '') {
      const m = Number(maxRecipientsStr.trim());
      if (!Number.isInteger(m) || m < 1) {
        setError('จำนวนทุนการศึกษาที่ให้ได้ต้องเป็นจำนวนเต็มอย่างน้อย 1 ทุน');
        return;
      }
      if (m < minAllowedRecipients) {
        setError(
          `จำนวนทุนสูงสุดต้องไม่น้อยกว่าจำนวนผู้ที่ได้รับทุนไปแล้ว (${minAllowedRecipients} คน)`,
        );
        return;
      }
      parsedMax = m;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onConfirm(num, parsedMax);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลได้');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-card border border-border rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-spring-pop">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
              <Wallet className="w-4 h-4" />
            </div>
            <h3 className="font-bold text-sm text-foreground">
              {isEditing ? 'แก้ไขงบประมาณและจำนวนทุนสูงสุด' : 'กำหนดงบประมาณและจำนวนทุนสูงสุด'}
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
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1.5">
              ยอดงบประมาณรวมประจำรอบ (บาท) <span className="text-destructive">*</span>
            </label>
            <div className="relative">
              <input
                type="text"
                autoFocus
                value={budgetStr}
                onChange={handleInputChange}
                placeholder="เช่น 500,000"
                className="w-full px-3.5 py-2.5 pr-12 text-base font-mono font-bold bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition"
              />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground">
                บาท
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1.5">
              จำนวนทุนการศึกษาที่ให้ได้สูงสุด (คน/ทุน)
            </label>
            <div className="relative">
              <input
                type="number"
                min={1}
                step={1}
                value={maxRecipientsStr}
                onChange={(e) => {
                  setMaxRecipientsStr(e.target.value);
                  setError(null);
                }}
                onWheel={(e) => e.currentTarget.blur()}
                placeholder="เช่น 5"
                className="w-full px-3.5 py-2.5 pr-12 text-base font-mono font-bold bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition"
              />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground">
                ทุน
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
              * สามารถแก้ไขได้ก่อนยืนยันผลขั้นสุดท้าย (Finalized) โดยต้องไม่น้อยกว่ายอดเงิน/จำนวนทุนที่จัดสรรไปแล้ว
            </p>
          </div>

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
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium rounded-xl border border-border bg-background hover:bg-muted text-foreground transition"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition shadow-2xs disabled:opacity-50"
            >
              {submitting ? 'กำลังบันทึก...' : 'บันทึกข้อมูล'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
