/**
 * แถวเดียวของเกณฑ์ย่อยในฟอร์มประเมิน (ฝั่งขวา)
 * - แบบ SCORED: เลือกคะแนนจาก Dropdown (Guide คะแนนที่ Admin กำหนด) หรือกรอกคะแนนเองในช่อง Input
 *   สองช่องผูกกับค่า score เดียวกัน — พิมพ์คะแนนตรง Guide จะเลือก Dropdown ให้อัตโนมัติ
 *   คะแนนที่ไม่ตรง Guide ใดถือเป็น "กำหนดเอง" (optionId = null) และส่ง score ตามที่กรอก
 *   หากยังไม่มี Guide จะแสดงช่อง Input ให้กรอกคะแนนเอง
 *   + Badge "เต็ม {maxScore}" [FR-EVL-05] [BR-EVL-03]
 * - แบบ TEXT: ช่องกรอกข้อความ
 * - ช่องคอมเมนต์ แสดงเฉพาะข้อที่ allowComment = true [FR-EVL-06] [BR-EVL-04]
 */
'use client';

import React from 'react';
import type { MyEvaluationItem } from '@/types/evaluation';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CustomSelect } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { matchOptionId } from '@/lib/evaluator-score-form';
import { cn } from '@/lib/utils';
import { MessageSquare, Check } from 'lucide-react';

// ค่าในฟอร์มของ 1 ข้อ (เก็บเป็น string เพื่อให้จัดการค่าว่างได้สะดวก) [FR-EVL-07]
export interface ScoreFormValue {
  score: string;
  comment: string;
  textValue: string;
  /** id ของตัวเลือกที่เลือก ('' = ยังไม่เลือก) [BR-EVL-03] */
  optionId: string;
}

// ค่าทั้งฟอร์ม: key = subCriteriaId
export type ScoreFormValues = Record<number, ScoreFormValue>;

interface ScoreInputRowProps {
  index: number;
  item: MyEvaluationItem;
  value: ScoreFormValue;
  /** ข้อผิดพลาดของคะแนนข้อนี้ (null = ไม่มีปัญหา) */
  scoreError: string | null;
  readOnly: boolean;
  onChange: (subCriteriaId: number, field: keyof ScoreFormValue, value: string) => void;
  /** เลือกตัวเลือกคะแนน: อัปเดต optionId + score พร้อมกัน */
  onOptionChange?: (subCriteriaId: number, optionId: string, score: string) => void;
}

export function ScoreInputRow({
  index,
  item,
  value,
  scoreError,
  readOnly,
  onChange,
  onOptionChange,
}: ScoreInputRowProps) {
  const sub = item.subCriteria;
  const isScored = sub.type === 'SCORED';
  const options = sub.options ?? [];
  const hasOptions = isScored && options.length > 0;
  const isFilled = isScored
    ? value.score.trim() !== '' && !scoreError
    : value.textValue.trim() !== '';

  // ค่าที่แสดงใน dropdown มาจากคะแนนจริงที่ตรงกับ Guide ตัวเลือก
  const matchedOptionId = hasOptions
    ? matchOptionId(value.score, options, value.optionId)
    : '';
  const optionSelectValue: number | '' =
    hasOptions && matchedOptionId !== '' ? Number(matchedOptionId) : '';
  // กรอกคะแนนเองที่ไม่ตรงกับ Guide ใด
  const isCustomScore =
    hasOptions && value.score.trim() !== '' && optionSelectValue === '';

  return (
    <Card
      id={`criteria-row-${item.subCriteriaId}`}
      className={cn(
        'transition-all duration-200',
        scoreError
          ? 'border-destructive/80 bg-destructive/5'
          : isFilled
            ? 'border-primary/40 bg-primary/[0.02] shadow-2xs'
            : 'border-border/80 bg-card hover:border-border',
      )}
    >
      <CardContent className="p-4 sm:p-5 flex flex-col gap-3">
        {/* หัวข้อเกณฑ์ย่อย + คะแนนเต็ม + ป้ายบอกสถานะกรอกแล้ว */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            {isFilled && (
              <span className="shrink-0 mt-0.5 w-4.5 h-4.5 rounded-full bg-emerald-500/15 text-emerald-600 flex items-center justify-center">
                <Check className="w-3 h-3 stroke-[3]" />
              </span>
            )}
            <span className="text-sm sm:text-base font-semibold text-foreground leading-snug">
              {index}. {sub.title}
            </span>
          </div>
          {isScored && sub.maxScore !== null && (
            <Badge variant="secondary" size="sm" className="shrink-0 font-mono">
              เต็ม {sub.maxScore}
            </Badge>
          )}
        </div>

        {isScored ? (
          <div className="space-y-1.5">
            <div className="flex flex-col sm:flex-row sm:items-start gap-2">
              {hasOptions && (
                <CustomSelect<number | ''>
                  id={`score-option-${item.subCriteriaId}`}
                  value={optionSelectValue}
                  error={Boolean(scoreError)}
                  onChange={(next) => {
                    if (next === '') return;
                    const option = options.find((row) => row.id === next);
                    if (option) {
                      onOptionChange?.(
                        item.subCriteriaId,
                        String(option.id),
                        String(option.score),
                      );
                    }
                  }}
                  options={options.map((option) => ({
                    value: option.id,
                    label: option.label,
                    badge: (
                      <Badge variant="secondary" size="sm" className="font-mono shrink-0">
                        {option.score} คะแนน
                      </Badge>
                    ),
                  }))}
                  wrapOptionLabel
                  placeholder="เลือกระดับคะแนนตาม Guide..."
                  disabled={readOnly}
                  className="w-full sm:flex-1 sm:max-w-xl"
                />
              )}

              {/* ช่องกรอกคะแนนเอง: ใช้คู่กับ Dropdown เสมอ หรือใช้เดี่ยวเมื่อไม่มี Guide */}
              <div className="flex items-center gap-2 shrink-0">
                <div className="w-24">
                  <Input
                    id={`score-input-${item.subCriteriaId}`}
                    type="number"
                    min={0}
                    max={sub.maxScore ?? undefined}
                    step={1}
                    inputMode="numeric"
                    value={value.score}
                    disabled={readOnly}
                    onChange={(e) =>
                      onChange(item.subCriteriaId, 'score', e.target.value)
                    }
                    placeholder="ระบุเอง"
                    aria-label={`กรอกคะแนนเอง ${sub.title}`}
                    aria-invalid={Boolean(scoreError)}
                    className={cn(
                      'text-right font-mono font-semibold',
                      scoreError && 'border-destructive focus:border-destructive',
                    )}
                  />
                </div>
                {sub.maxScore !== null && (
                  <span className="text-xs text-muted-foreground font-mono whitespace-nowrap">
                    / {sub.maxScore}
                  </span>
                )}
              </div>
            </div>

            {isCustomScore && !scoreError && (
              <p className="text-xs text-muted-foreground">
                <Badge variant="secondary" size="sm" className={cn(!readOnly && 'mr-1.5')}>
                  กำหนดเอง
                </Badge>
                {!readOnly && 'คะแนนนี้ไม่อยู่ใน Guide — ระบบจะบันทึกคะแนนตามที่กรอก'}
              </p>
            )}

            {scoreError && (
              <p className="text-xs text-destructive mt-1 font-medium flex items-center gap-1.5">
                <span>•</span> {scoreError}
              </p>
            )}
          </div>
        ) : (
          /* แบบ TEXT: ช่องกรอกข้อความ */
          <div className="space-y-1.5">
            <textarea
              id={`text-input-${item.subCriteriaId}`}
              value={value.textValue}
              disabled={readOnly}
              onChange={(e) => onChange(item.subCriteriaId, 'textValue', e.target.value)}
              rows={3}
              placeholder={readOnly ? 'ไม่ได้ระบุข้อความ' : 'กรอกข้อความสรุปการประเมิน...'}
              className={cn(
                'w-full p-3 text-sm border rounded-xl bg-background/60 resize-y transition-all duration-150',
                'placeholder:text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary',
                'disabled:opacity-100 disabled:cursor-default disabled:bg-muted/30 disabled:text-foreground',
                scoreError
                  ? 'border-destructive bg-destructive/5 text-destructive ring-2 ring-destructive/20'
                  : 'border-border hover:border-slate-300',
              )}
            />
            {scoreError && (
              <p className="text-xs text-destructive mt-1 font-medium flex items-center gap-1.5">
                <span>•</span> {scoreError}
              </p>
            )}
          </div>
        )}

        {/* ช่องคอมเมนต์ แสดงเฉพาะข้อที่เปิดรับคอมเมนต์ */}
        {sub.allowComment && (
          <div className="flex flex-col gap-1.5 pt-2 border-t border-border/60">
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4 text-primary" />
              ความคิดเห็นเพิ่มเติมรายข้อ (ไม่บังคับ):
            </label>
            <textarea
              value={value.comment}
              disabled={readOnly}
              onChange={(e) => onChange(item.subCriteriaId, 'comment', e.target.value)}
              rows={2}
              placeholder={readOnly ? 'ไม่มีความคิดเห็นเพิ่มเติม' : 'ระบุข้อคิดเห็นเพื่อประกอบการพิจารณา...'}
              className="w-full p-2.5 text-sm border border-border rounded-xl bg-background/60 resize-y transition-all duration-150 placeholder:text-muted-foreground/70 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary disabled:opacity-100 disabled:cursor-default disabled:bg-muted/30 disabled:text-foreground"
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
