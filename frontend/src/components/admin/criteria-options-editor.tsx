'use client';

import React from 'react';
import { ArrowDown, ArrowUp, ListChecks, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Alert } from '@/components/ui/alert';
import {
  validateSubCriteriaOptions,
  type SubCriteriaOptionDraft,
} from '@/lib/criteria-options';

// Re-export เพื่อให้ไฟล์ที่ import เดิมใช้งานได้ต่อ
export type { SubCriteriaOptionDraft };
export { validateSubCriteriaOptions };

/**
 * Guide คะแนน (Dropdown) สำหรับเกณฑ์ย่อยแบบ SCORED — Feature 1 [BR-EVL-03]
 * Admin กำหนดคะแนนเต็ม (maxScore) ของข้อก่อน แล้วสร้างตัวเลือกคะแนน (เช่น 5 / 3 / 2 / 0)
 * เพื่อให้ผู้ประเมินเลือกคะแนนจาก Dropdown
 */
export interface CriteriaOptionsEditorProps {
  options: SubCriteriaOptionDraft[];
  maxScore: number;
  disabled?: boolean;
  onChange: (next: SubCriteriaOptionDraft[]) => void;
}

interface CriteriaOptionRowProps {
  option: SubCriteriaOptionDraft;
  index: number;
  total: number;
  maxScore: number;
  disabled: boolean;
  onUpdate: (index: number, patch: Partial<SubCriteriaOptionDraft>) => void;
  onRemove: (index: number) => void;
  onMove: (index: number, direction: -1 | 1) => void;
}

function CriteriaOptionRow({
  option,
  index,
  total,
  maxScore,
  disabled,
  onUpdate,
  onRemove,
  onMove,
}: CriteriaOptionRowProps) {
  const rowNumber = index + 1;
  const hasValidMaxScore = Number.isInteger(maxScore) && maxScore > 0;

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-2 bg-card border border-border/80 rounded-xl p-2">
      <div className="flex items-center gap-1 shrink-0">
        <span className="text-xs font-mono text-muted-foreground w-5 text-center">
          {rowNumber}.
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={disabled || index === 0}
          onClick={() => onMove(index, -1)}
          title="เลื่อนขึ้น"
          aria-label={`เลื่อนตัวเลือกที่ ${rowNumber} ขึ้น`}
          className="h-8 w-8 text-muted-foreground"
        >
          <ArrowUp className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={disabled || index === total - 1}
          onClick={() => onMove(index, 1)}
          title="เลื่อนลง"
          aria-label={`เลื่อนตัวเลือกที่ ${rowNumber} ลง`}
          className="h-8 w-8 text-muted-foreground"
        >
          <ArrowDown className="h-3.5 w-3.5" />
        </Button>
      </div>

      <div className="flex-1 min-w-0">
        <Input
          type="text"
          disabled={disabled}
          value={option.label}
          onChange={(e) => onUpdate(index, { label: e.target.value })}
          placeholder="ชื่อตัวเลือก เช่น หอในมหาวิทยาลัย หรือ ค่าเช่าต่ำกว่า 2,000 บาท"
          aria-label={`ชื่อตัวเลือกที่ ${rowNumber}`}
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
            value={Number.isNaN(option.score) ? '' : option.score}
            onChange={(e) => {
              const raw = e.target.value;
              const parsed = raw === '' ? Number.NaN : Number(raw);
              onUpdate(index, { score: parsed });
            }}
            aria-label={`คะแนนตัวเลือกที่ ${rowNumber}`}
            className="h-9 px-2 py-1 text-right font-mono font-semibold text-sm"
          />
        </div>
        {!disabled && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onRemove(index)}
            title="ลบตัวเลือกนี้"
            aria-label={`ลบตัวเลือกที่ ${rowNumber}`}
            className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
    </div>
  );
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
          <span>ตัวเลือกคะแนน (Dropdown)</span>
          {options.length > 0 && (
            <span className="font-normal text-muted-foreground">
              ({options.length} รายการ)
            </span>
          )}
        </div>
        {!disabled && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!hasValidMaxScore}
            title={hasValidMaxScore ? undefined : 'กรุณากำหนดคะแนนเต็มก่อน'}
            onClick={handleAdd}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
          >
            เพิ่มตัวเลือกคะแนน
          </Button>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        {hasValidMaxScore
          ? `เพิ่มตัวเลือกคะแนน (0–${maxScore}) เพื่อให้ผู้ประเมินเลือกจาก Dropdown`
          : 'กำหนดคะแนนเต็มของข้อนี้ก่อน จึงจะเพิ่มตัวเลือกคะแนนได้'}
      </p>

      {!hasValidMaxScore && !disabled && (
        <Alert variant="warning" className="py-2.5">
          กรุณากำหนดคะแนนเต็มของข้อย่อยให้มากกว่า 0 ก่อนสร้างตัวเลือกคะแนน
        </Alert>
      )}

      {options.length === 0 ? (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-dashed border-border bg-card/50 px-3.5 py-3 text-xs text-muted-foreground">
          <span>ยังไม่มีตัวเลือกคะแนน</span>
          {!disabled && hasValidMaxScore && (
            <Button type="button" size="sm" onClick={handleAdd}>
              เพิ่มตัวเลือกแรก
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {options.map((opt, idx) => (
            <CriteriaOptionRow
              key={idx}
              option={opt}
              index={idx}
              total={options.length}
              maxScore={maxScore}
              disabled={disabled}
              onUpdate={handleUpdate}
              onRemove={handleRemove}
              onMove={handleMove}
            />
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
