'use client';

import React from 'react';
import { ArrowDown, ArrowUp, ListChecks, Plus, Trash2 } from 'lucide-react';

/**
 * ตัวเลือกคะแนน (dropdown) สำหรับเกณฑ์ย่อยแบบ SCORED — Feature 1 [BR-EVL-03]
 * Intentional spec deviation from FR-CRT-13 / decision E1 (no rubric):
 * approved to store selectable score options per SCORED sub-criterion.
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

  const handleAdd = () => {
    if (disabled) return;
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
    <div className="mt-2 rounded-xl border border-border/70 bg-muted/20 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <ListChecks className="h-3.5 w-3.5 text-primary" />
          <span>ตัวเลือกคะแนนแนะนำ (Dropdown)</span>
          <span className="font-normal text-muted-foreground">
            ({options.length} รายการ)
          </span>
        </div>
        {!disabled && (
          <button
            type="button"
            onClick={handleAdd}
            className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg bg-background border border-border hover:bg-muted text-foreground transition cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            เพิ่มตัวเลือกคะแนน
          </button>
        )}
      </div>

      <p className="text-[11px] text-muted-foreground">
        ตัวเลือกเหล่านี้เป็นเพียงคะแนนแนะนำ (preset): ผู้ประเมินเลือกเพื่อเติมคะแนน
        แล้วยังแก้ไขตัวเลขเองได้เสมอก่อนบันทึก
      </p>

      {options.length === 0 ? (
        <p className="text-[11px] text-muted-foreground">
          ไม่มีตัวเลือกคะแนน — ผู้ประเมินจะกรอกคะแนนเองเป็นตัวเลข 0–{maxScore || 0}
        </p>
      ) : (
        <div className="space-y-2">
          {options.map((opt, idx) => (
            <div
              key={idx}
              className="flex flex-col sm:flex-row sm:items-center gap-2 bg-background border border-border/80 rounded-lg p-2"
            >
              <div className="flex items-center gap-1 shrink-0">
                <span className="text-[11px] font-mono text-muted-foreground w-5 text-center">
                  {idx + 1}.
                </span>
                <button
                  type="button"
                  disabled={disabled || idx === 0}
                  onClick={() => handleMove(idx, -1)}
                  title="เลื่อนขึ้น"
                  aria-label={`เลื่อนตัวเลือกที่ ${idx + 1} ขึ้น`}
                  className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={disabled || idx === options.length - 1}
                  onClick={() => handleMove(idx, 1)}
                  title="เลื่อนลง"
                  aria-label={`เลื่อนตัวเลือกที่ ${idx + 1} ลง`}
                  className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
              </div>

              <input
                type="text"
                disabled={disabled}
                value={opt.label}
                onChange={(e) => handleUpdate(idx, { label: e.target.value })}
                placeholder="ชื่อตัวเลือก เช่น หอในมหาวิทยาลัย หรือ ค่าเช่าต่ำกว่า 2,000 บาท"
                aria-label={`ชื่อตัวเลือกที่ ${idx + 1}`}
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary disabled:bg-muted disabled:text-muted-foreground"
              />

              <div className="flex items-center justify-between sm:justify-end gap-1.5 shrink-0">
                <span className="text-[11px] text-muted-foreground">คะแนน:</span>
                <input
                  type="number"
                  min={0}
                  max={maxScore > 0 ? maxScore : undefined}
                  step={1}
                  disabled={disabled}
                  value={Number.isNaN(opt.score) ? '' : opt.score}
                  onChange={(e) => {
                    const raw = e.target.value;
                    const parsed = raw === '' ? Number.NaN : Number(raw);
                    handleUpdate(idx, { score: parsed });
                  }}
                  aria-label={`คะแนนตัวเลือกที่ ${idx + 1}`}
                  className="w-16 px-2 py-1 text-right font-mono font-semibold text-xs bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary disabled:bg-muted disabled:text-muted-foreground"
                />
                {!disabled && (
                  <button
                    type="button"
                    onClick={() => handleRemove(idx)}
                    title="ลบตัวเลือกนี้"
                    aria-label={`ลบตัวเลือกที่ ${idx + 1}`}
                    className="p-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded transition cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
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
