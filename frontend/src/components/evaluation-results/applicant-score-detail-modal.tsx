'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { Award, User, Loader2, AlertCircle } from 'lucide-react';
import {
  Button,
  Modal,
  ModalHeader,
  ModalBody,
  ModalFooter,
} from '@/components/ui';
import { fetchApplicantEvaluationResults } from '@/services/evaluation-results.service';
import type {
  ApplicantEvaluationItemDetail,
  ApplicantEvaluationResultsResponse,
} from '@/types/evaluation-results';

interface ApplicantScoreDetailModalProps {
  applicantId: number | null;
  isOpen: boolean;
  onClose: () => void;
}

export function ApplicantScoreDetailModal({
  applicantId,
  isOpen,
  onClose,
}: ApplicantScoreDetailModalProps) {
  const [data, setData] =
    useState<ApplicantEvaluationResultsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !applicantId) return;

    let isMounted = true;
    Promise.resolve()
      .then(() => {
        if (!isMounted) return;
        setLoading(true);
        setError(null);
        return fetchApplicantEvaluationResults(applicantId);
      })
      .then((res) => {
        if (isMounted && res) {
          setData(res);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(
            err instanceof Error
              ? err.message
              : 'เกิดข้อผิดพลาดในการโหลดข้อมูล',
          );
        }
      })
      .finally(() => {
        if (isMounted) {
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [applicantId, isOpen]);

  // สร้างแถวเกณฑ์อ้างอิงจากกรรมการท่านแรก และจับคู่คะแนนของกรรมการทุกคนตาม subCriteriaId
  const { criteriaRows, evaluatorItemMaps } = useMemo(() => {
    const evals = data?.evaluations ?? [];
    const baseItems = evals[0]?.items ?? [];
    const maps = evals.map((ev) => {
      const m = new Map<number, ApplicantEvaluationItemDetail>();
      for (const item of ev.items) {
        m.set(item.subCriteriaId, item);
      }
      return m;
    });
    return { criteriaRows: baseItems, evaluatorItemMaps: maps };
  }, [data]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="4xl">
      <ModalHeader
        title="รายละเอียดผลคะแนนการประเมิน"
        subtitle={
          data
            ? `${data.applicant.titlePrefix}${data.applicant.firstName} ${data.applicant.lastName} (${data.applicant.studentCode}) - ${data.applicant.major}`
            : 'กำลังโหลดข้อมูลผู้สมัคร...'
        }
        icon={Award}
        iconClassName="text-primary"
        onClose={onClose}
      />

      <ModalBody className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
        {loading && (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <span className="text-sm">กำลังโหลดรายละเอียดคะแนน...</span>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-3 p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm font-medium">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {data && !loading && (
          <>
            {/* Overview Score Capsule */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4.5 rounded-2xl bg-muted/30 border border-border/80">
              <div className="flex flex-col">
                <span className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">
                  คะแนนเฉลี่ยรวม (Final Score)
                </span>
                <span className="text-2xl font-bold font-mono text-foreground mt-0.5">
                  {data.finalScore.display}{' '}
                  <span className="text-xs font-normal text-muted-foreground font-sans">
                    คะแนน
                  </span>
                </span>
                <span className="text-xs text-muted-foreground mt-1">
                  คำนวณแบบน้ำหนักเท่ากัน (Equal Weight)
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">
                  จำนวนกรรมการที่ส่งผล (Submitted)
                </span>
                <span className="text-2xl font-bold font-mono text-foreground mt-0.5">
                  {data.evaluations.length}{' '}
                  <span className="text-xs font-normal text-muted-foreground font-sans">
                    ท่าน
                  </span>
                </span>
                <span className="text-xs text-muted-foreground mt-1">
                  แสดงผลเปรียบเทียบทั้งหมดในตารางด้านล่าง
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">
                  ผลการเรียนสะสม (GPAX)
                </span>
                <span className="text-2xl font-bold font-mono text-foreground mt-0.5">
                  {data.applicant.gpa.toFixed(2)}
                </span>
                <span className="text-xs text-muted-foreground mt-1">
                  ใช้พิจารณา Tie-break ลำดับถัดไป
                </span>
              </div>
            </div>

            {/* Side-by-Side Comparison Matrix */}
            {data.evaluations.length === 0 ? (
              <div className="text-center py-12 border border-dashed border-border/80 rounded-2xl bg-muted/10">
                <p className="text-foreground font-semibold text-sm">
                  ยังไม่มีผู้ประเมินยืนยันส่งผลคะแนนสำหรับผู้สมัครรายนี้
                </p>
                <p className="text-muted-foreground text-xs mt-1">
                  (คะแนนในสถานะแบบร่างจะไม่ถูกนำมาคำนวณในส่วนนี้)
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <User className="w-4 h-4 text-primary" />
                    <span>
                      ตารางเปรียบเทียบคะแนนกรรมการทุกท่าน ({data.evaluations.length} ท่าน)
                    </span>
                  </h4>
                  {data.evaluations.length > 2 && (
                    <span className="text-xs text-muted-foreground">
                      เลื่อนตารางแนวนอนเพื่อดูกรรมการทั้งหมดได้
                    </span>
                  )}
                </div>

                <div className="border border-border/80 rounded-2xl overflow-hidden shadow-2xs bg-card">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-muted/40 border-b border-border/80 text-muted-foreground font-semibold">
                        <tr>
                          <th className="py-3 px-3 w-12 text-center">ลำดับ</th>
                          <th className="py-3 px-3 min-w-[220px]">
                            เกณฑ์การพิจารณา
                          </th>
                          {data.evaluations.map((ev) => (
                            <th
                              key={ev.evaluatorId}
                              className="py-3 px-3 text-center min-w-[170px] border-l border-border/60"
                            >
                              <div className="font-bold text-foreground">
                                {ev.evaluatorName}
                              </div>
                              <div className="text-[11px] font-normal text-muted-foreground mt-0.5">
                                {ev.submittedAt
                                  ? new Date(ev.submittedAt).toLocaleString(
                                      'th-TH',
                                      {
                                        dateStyle: 'short',
                                        timeStyle: 'short',
                                      },
                                    )
                                  : '-'}
                              </div>
                            </th>
                          ))}
                          <th className="py-3 px-3 w-28 text-center border-l border-border/60 bg-primary/5 text-primary">
                            ค่าเฉลี่ยรายข้อ
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/40 text-foreground">
                        {criteriaRows.map((criteria, idx) => {
                          const rowScores = evaluatorItemMaps
                            .map((m) => m.get(criteria.subCriteriaId)?.score)
                            .filter((s): s is number => typeof s === 'number');
                          const rowAverage =
                            criteria.type === 'SCORED' && rowScores.length > 0
                              ? (
                                  rowScores.reduce((a, b) => a + b, 0) /
                                  rowScores.length
                                ).toFixed(2)
                              : '-';

                          return (
                            <tr
                              key={criteria.subCriteriaId}
                              className="hover:bg-muted/20 transition-colors"
                            >
                              <td className="py-3 px-3 text-center text-muted-foreground font-mono align-top">
                                {idx + 1}
                              </td>
                              <td className="py-3 px-3 align-top">
                                <div className="font-semibold text-foreground">
                                  {criteria.title}
                                </div>
                                {criteria.maxScore !== null ? (
                                  <span className="inline-block mt-1 px-2 py-0.5 rounded bg-muted text-muted-foreground font-mono text-xs">
                                    เต็ม {criteria.maxScore}
                                  </span>
                                ) : (
                                  <span className="inline-block mt-1 px-2 py-0.5 rounded bg-muted text-muted-foreground text-xs">
                                    ไม่มีคะแนน
                                  </span>
                                )}
                              </td>
                              {data.evaluations.map((ev, evIdx) => {
                                const cell = evaluatorItemMaps[evIdx]?.get(
                                  criteria.subCriteriaId,
                                );
                                return (
                                  <td
                                    key={ev.evaluatorId}
                                    className="py-3 px-3 text-center align-top border-l border-border/50"
                                  >
                                    {criteria.type === 'SCORED' && (
                                      <div>
                                        {cell && cell.score !== null ? (
                                          <span className="inline-block px-2.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 font-bold font-mono">
                                            {cell.score}
                                          </span>
                                        ) : (
                                          <span className="text-muted-foreground">
                                            -
                                          </span>
                                        )}
                                      </div>
                                    )}
                                    {cell?.comment && (
                                      <div className="mt-1.5 text-left text-xs text-foreground/90 bg-muted/40 p-2 rounded-lg border border-border/50">
                                        <span className="font-semibold text-muted-foreground">
                                          ความเห็น:{' '}
                                        </span>
                                        {cell.comment}
                                      </div>
                                    )}
                                    {cell?.textValue && (
                                      <div className="mt-1 text-left text-xs text-foreground/90 bg-muted/40 p-2 rounded-lg border border-border/50">
                                        {cell.textValue}
                                      </div>
                                    )}
                                  </td>
                                );
                              })}
                              <td className="py-3 px-3 text-center align-top border-l border-border/60 bg-primary/5 font-mono font-bold text-primary">
                                {rowAverage}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot className="bg-muted/30 border-t border-border/80 font-semibold text-foreground">
                        <tr>
                          <td colSpan={2} className="py-3 px-3 text-right">
                            คะแนนรวมของกรรมการแต่ละท่าน:
                          </td>
                          {data.evaluations.map((ev) => (
                            <td
                              key={ev.evaluatorId}
                              className="py-3 px-3 text-center text-sm font-bold text-primary font-mono border-l border-border/60"
                            >
                              {ev.totalScore ?? 0} คะแนน
                            </td>
                          ))}
                          <td className="py-3 px-3 text-center text-sm font-bold text-primary font-mono border-l border-border/60 bg-primary/10">
                            {data.finalScore.display}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </ModalBody>

      <ModalFooter className="flex justify-end p-4 border-t border-border/70 bg-muted/20">
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          ปิดหน้าต่าง
        </Button>
      </ModalFooter>
    </Modal>
  );
}
