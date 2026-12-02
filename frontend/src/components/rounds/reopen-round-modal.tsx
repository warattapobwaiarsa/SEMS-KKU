'use client';

import React, { useState } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import {
  Button,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
} from '@/components/ui';
import { reopenRound } from '@/services/rounds.service';

interface ReopenRoundModalProps {
  isOpen: boolean;
  roundId: number;
  roundName: string;
  onClose: () => void;
  onSuccess: () => void;
}

const MAX_REASON_LENGTH = 500;

export function ReopenRoundModal({
  isOpen,
  roundId,
  roundName,
  onClose,
  onSuccess,
}: ReopenRoundModalProps) {
  const [reason, setReason] = useState('');
  const [reopening, setReopening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmedReason = reason.trim();
  const canSubmit =
    trimmedReason.length > 0 && trimmedReason.length <= MAX_REASON_LENGTH;

  const handleReopen = async () => {
    if (!canSubmit || reopening) return;

    try {
      setReopening(true);
      setError(null);
      await reopenRound(roundId, { reason: trimmedReason });
      setReason('');
      setError(null);
      onSuccess();
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'เกิดข้อผิดพลาดในการเปิดรอบอีกครั้ง',
      );
    } finally {
      setReopening(false);
    }
  };

  const handleClose = () => {
    if (reopening) return;
    setReason('');
    setError(null);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      size="lg"
      preventCloseOnBackdrop={reopening}
    >
      <ModalHeader
        title="ยืนยันการเปิดรอบอีกครั้ง"
        icon={RotateCcw}
        onClose={handleClose}
      />
      <ModalBody className="space-y-4">
        <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-4 text-xs leading-relaxed text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-300">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div className="space-y-1.5">
              <p className="font-bold">
                การเปิดรอบอีกครั้งจะไม่ลบข้อมูลเดิมของรอบทุน
              </p>
              <ul className="list-disc space-y-1 pl-4">
                <li>
                  ผลประเมินที่ส่งแล้ว (Submitted) จะคงสถานะเดิมและคะแนนเดิม
                </li>
                <li>
                  ผู้ประเมินจะสามารถบันทึก ส่ง และแก้ไขผลของตนเองได้อีกครั้ง
                  ขณะที่รอบเปิดอยู่
                </li>
                <li>
                  ผลการจัดสรรที่ยังไม่ Finalized จะยังคงอยู่
                  และระบบจะไม่เปิดสถานะการจัดสรรให้อัตโนมัติ
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border/80 bg-muted/30 p-3.5 text-xs text-muted-foreground">
          <p>
            รอบทุน:{' '}
            <span className="font-semibold text-foreground">{roundName}</span>
          </p>
          <p className="mt-1">
            หากผลการจัดสรรทุนถูกยืนยันผล (Finalized) แล้ว
            ระบบจะไม่อนุญาตให้เปิดรอบอีกครั้ง
          </p>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="reopen-reason"
            className="block text-xs font-semibold text-foreground"
          >
            เหตุผลในการเปิดรอบอีกครั้ง{' '}
            <span className="text-destructive">*</span>
          </label>
          <textarea
            id="reopen-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={4}
            maxLength={MAX_REASON_LENGTH}
            placeholder="ระบุเหตุผล เช่น ต้องการเปิดรับการประเมินเพิ่มเติม"
            className="w-full resize-none rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>จำเป็นต้องระบุเหตุผลก่อนยืนยัน</span>
            <span>
              {trimmedReason.length}/{MAX_REASON_LENGTH}
            </span>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="font-medium">{error}</span>
          </div>
        )}
      </ModalBody>
      <ModalFooter>
        <Button
          type="button"
          variant="secondary"
          onClick={handleClose}
          disabled={reopening}
        >
          ยกเลิก
        </Button>
        <Button
          type="button"
          onClick={handleReopen}
          disabled={!canSubmit || reopening}
          isLoading={reopening}
        >
          ยืนยันเปิดรอบอีกครั้ง
        </Button>
      </ModalFooter>
    </Modal>
  );
}
