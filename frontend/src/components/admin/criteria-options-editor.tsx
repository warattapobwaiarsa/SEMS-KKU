'use client';

import React from 'react';
import { ArrowDown, ArrowUp, ListChecks, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Alert } from '@/components/ui/alert';

/**
 * Guide คะแนน (Dropdown) สำหรับเกณฑ์ย่อยแบบ SCORED — Feature 1 [BR-EVL-03]
 * Admin กำหนดคะแนนเต็ม (maxScore) ของข้อก่อน แล้วสร้างตัวเลือกคะแนน (เช่น 5 / 3 / 2 / 0)
 * เพื่อให้ผู้ประเมินเลือกคะแนนจาก Dropdown
 */
export interface SubCriteriaOptionDraft {
  label: string;
  score: number;
}

export interface CriteriaOptionsEditorProps {
  options: SubCriteriaOptionDraft[];
  maxScore: number;
  disabled?: boolean;
  onChange: (next: SubCriteriaOptionDraft[]) => void;
}

/**
 * ตรวจสอบความถูกต้องของตัวเลือกคะแนนในเกณฑ์ย่อย (mirror กฎฝั่ง backend):
 * - label ห้ามว่าง และห้ามซ้ำกันในเกณฑ์ย่อยเดียวกัน
 * - score ต้องเป็นจำนวนเต็มตั้งแต่ 0 ถึง maxScore
 */
export function validateSubCriteriaOptions(
  options: SubCriteriaOptionDraft[],
  maxScore: number,
): string | null {
  if (!options || options.length === 0) return null;

  const seen = new Set<string>();
  for (let i = 0; i < options.length; i++) {
    const opt = options[i];
    const trimmed = opt.label.trim();
    if (!trimmed) {
      return `ตัวเลือกที่ ${i + 1}: กรุณาระบุชื่อตัวเลือก (ห้ามเว้นว่าง)`;
    }
    if (seen.has(trimmed)) {
      return `ตัวเลือก "${trimmed}" ซ้ำกันในเกณฑ์ย่อยเดียวกัน`;
    }
    seen.add(trimmed);

    if (
      typeof opt.score !== 'number' ||
      !Number.isInteger(opt.score) ||
      opt.score < 0 ||
      (Number.isInteger(maxScore) && maxScore > 0 && opt.score > maxScore)
    ) {
      const maxText = Number.isInteger(maxScore) && maxScore > 0 ? maxScore : 0;
      return `ตัวเลือก "${trimmed}": คะแนนต้องเป็นจำนวนเต็มตั้งแต่ 0 ถึง ${maxText}`;
    }
  }
  return null;
}

export function CriteriaOptionsEditor({
  options,
  maxScore,
  disabled = false,
  onChange,
}: CriteriaOptionsEditorProps) {
  const validationError = validateSubCriteriaOptions(options, maxScore);
  const hasValidMaxScore = Number.isInteger(maxScore) && maxScore > 0;

  const handleAdd = () => {
    if (disabled || !hasValidMaxScore) return;
    onChange([...options, { label: '', score: 0 }]);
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

  const handleUpdate = (
    index: number,
    patch: Partial<SubCriteriaOptionDraft>,
  ) => {
    if (disabled) return;
    onChange(
      options.map((opt, idx) => (idx === index ? { ...opt, ...patch } : opt)),
    );
  };

  return (
    <div className="mt-2 rounded-2xl border border-border/70 bg-muted/20 p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <ListChecks className="h-4 w-4 text-primary" />
          <span>Guide คะแนนสำหรับ Dropdown</span>
          <span className="font-normal text-muted-foreground">
            ({options.length} รายการ)
          </span>
        </div>
        {!disabled && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!hasValidMaxScore}
            onClick={handleAdd}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
          >
            เพิ่มตัวเลือกคะแนน
          </Button>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        กำหนดคะแนนเต็มของข้อนี้ก่อน แล้วสร้าง Guide ตัวเลือกคะแนน (0–{hasValidMaxScore ? maxScore : 0})
        เพื่อให้ผู้ประเมินเลือกจาก Dropdown
      </p>

      {!hasValidMaxScore && !disabled && (
        <Alert variant="warning" className="py-2.5">
          กรุณากำหนดคะแนนเต็มของข้อย่อยให้มากกว่า 0 ก่อนสร้าง Guide ตัวเลือกคะแนน
        </Alert>
      )}

      {options.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          ยังไม่มี Guide ตัวเลือกคะแนน — กรุณากด &quot;เพิ่มตัวเลือกคะแนน&quot; เพื่อสร้างรายการให้ผู้ประเมินเลือก
        </p>
      ) : (
        <div className="space-y-2">
          {options.map((opt, idx) => (
            <div
              key={idx}
              className="flex flex-col sm:flex-row sm:items-center gap-2 bg-card border border-border/80 rounded-xl p-2"
            >
              <div className="flex items-center gap-1 shrink-0">
                <span className="text-xs font-mono text-muted-foreground w-5 text-center">
                  {idx + 1}.
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={disabled || idx === 0}
                  onClick={() => handleMove(idx, -1)}
                  title="เลื่อนขึ้น"
                  aria-label={`เลื่อนตัวเลือกที่ ${idx + 1} ขึ้น`}
                  className="h-8 w-8 text-muted-foreground"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={disabled || idx === options.length - 1}
                  onClick={() => handleMove(idx, 1)}
                  title="เลื่อนลง"
                  aria-label={`เลื่อนตัวเลือกที่ ${idx + 1} ลง`}
                  className="h-8 w-8 text-muted-foreground"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </Button>
              </div>

              <div className="flex-1 min-w-0">
                <Input
                  type="text"
                  disabled={disabled}
                  value={opt.label}
                  onChange={(e) => handleUpdate(idx, { label: e.target.value })}
                  placeholder="ชื่อตัวเลือก เช่น หอในมหาวิทยาลัย หรือ ค่าเช่าต่ำกว่า 2,000 บาท"
                  aria-label={`ชื่อตัวเลือกที่ ${idx + 1}`}
                  className="h-9 py-1.5 text-sm"
                />
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-1.5 shrink-0">
                <span className="text-xs text-muted-foreground">คะแนน:</span>
                <div className="w-20">
                  <Input
                    type="number"
                    min={0}
                    max={hasValidMaxScore ? maxScore : undefined}
                    step={1}
                    disabled={disabled}
                    value={Number.isNaN(opt.score) ? '' : opt.score}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const parsed = raw === '' ? Number.NaN : Number(raw);
                      handleUpdate(idx, { score: parsed });
                    }}
                    aria-label={`คะแนนตัวเลือกที่ ${idx + 1}`}
                    className="h-9 px-2 py-1 text-right font-mono font-semibold text-sm"
                  />
                </div>
                {!disabled && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => handleRemove(idx)}
                    title="ลบตัวเลือกนี้"
                    aria-label={`ลบตัวเลือกที่ ${idx + 1}`}
                    className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {validationError && (
        <p className="text-xs font-medium text-destructive" role="alert">
          {validationError}
        </p>
      )}
    </div>
  );
}
