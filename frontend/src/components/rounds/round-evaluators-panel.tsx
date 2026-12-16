'use client';

import React, { useEffect, useState } from 'react';
import { Save, Users } from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui';
import { EvaluatorMultiSelect } from './evaluator-multi-select';
import { assignRoundEvaluators } from '@/services/rounds.service';
import { ApiError } from '@/lib/api-client';
import type { AssignedEvaluator } from '@/types/rounds';

export interface RoundEvaluatorsPanelProps {
  roundId: number;
  evaluators: AssignedEvaluator[];
  readOnly?: boolean;
  onUpdated?: () => void;
  /** แจ้งหน้าหลักว่ามีการแก้รายชื่อผู้ประเมินที่ยังไม่บันทึก */
  onDirtyChange?: (dirty: boolean) => void;
}

export function RoundEvaluatorsPanel({
  roundId,
  evaluators,
  readOnly = false,
  onUpdated,
  onDirtyChange,
}: RoundEvaluatorsPanelProps) {
  const [selectedIds, setSelectedIds] = useState<number[]>(() =>
    evaluators.map((e) => e.id),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const hasChanges = (() => {
    const initialSet = new Set(evaluators.map((e) => e.id));
    if (initialSet.size !== selectedIds.length) return true;
    return selectedIds.some((id) => !initialSet.has(id));
  })();

  useEffect(() => {
    onDirtyChange?.(hasChanges);
  }, [hasChanges, onDirtyChange]);

  const handleSave = async () => {
    setError(null);
    setSuccessMsg(null);
    if (selectedIds.length === 0) {
      setError('กรุณาเลือกผู้ประเมินประจำรอบทุนอย่างน้อย 1 คน');
      return;
    }
    setSaving(true);
    try {
      await assignRoundEvaluators(roundId, selectedIds);
      setSuccessMsg('บันทึกรายชื่อผู้ประเมินประจำรอบทุนเรียบร้อยแล้ว');
      onUpdated?.();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'ไม่สามารถบันทึกรายชื่อผู้ประเมินได้',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="border-border/80 shadow-xs">
      <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-primary" />
          <CardTitle className="text-base">ผู้ประเมินประจำรอบทุน</CardTitle>
          <Badge variant="secondary">{selectedIds.length} คน</Badge>
        </div>
        {!readOnly && (
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={!hasChanges}
            isLoading={saving}
            leftIcon={<Save className="w-3.5 h-3.5" />}
            onClick={handleSave}
          >
            บันทึกผู้ประเมิน
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {error && <Alert variant="destructive">{error}</Alert>}
        {successMsg && <Alert variant="success">{successMsg}</Alert>}

        <p className="text-xs text-muted-foreground">
          {readOnly
            ? 'รายชื่อผู้ประเมินถูกล็อกระหว่างที่รอบเปิดประเมิน — ต้องปิดรอบก่อนจึงจะแก้ไขได้'
            : 'เฉพาะผู้ประเมินที่มีชื่อในรายการด้านล่างเท่านั้นที่จะมองเห็นและเข้าประเมินรอบทุนนี้ได้เมื่อรอบเปิด'}
        </p>

        <EvaluatorMultiSelect
          selectedIds={selectedIds}
          onChange={(ids) => {
            setSelectedIds(ids);
            setSuccessMsg(null);
            if (ids.length > 0) setError(null);
          }}
          disabled={readOnly}
          error={Boolean(error) && selectedIds.length === 0}
          initialEvaluators={evaluators}
        />
      </CardContent>
    </Card>
  );
}
