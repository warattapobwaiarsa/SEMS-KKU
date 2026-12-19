/**
 * หน้าประเมินแบบแบ่งจอ (Split-screen scoring page)
 * Route: /evaluator/rounds/[id]/applicants/[applicantId]
 *
 * ฝั่งซ้าย: ข้อมูลผู้สมัคร อ่านอย่างเดียว [FR-APP-03] [BR-APP-04]
 * ฝั่งขวา: ฟอร์มคะแนน + บันทึกอัตโนมัติทุก 3 วินาที [FR-EVL-08] + ปุ่มส่งผล [FR-EVL-11]
 *
 * อัปเกรด Sprint 1:
 * - Resizable Split Pane พร้อมโหมด Focus Mode / Presets
 * - Sequential Navigation Bar สลับผู้สมัคร [คนก่อนหน้า] - [คนถัดไป] พร้อม Unsaved State Guard
 * - Cloud Auto-save indicator นุ่มนวล
 *
 * ทุก request ระบุตัวตนด้วย session cookie `sems_session` [FR-AUTH-01]
 * ไม่แสดงคะแนนหรือชื่อผู้ประเมินคนอื่น [BR-SCR-01]
 */
'use client';

import { use, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { PageHeader } from '@/components/ui/page-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { Alert } from '@/components/ui/alert';
import { ApplicantProfilePanel } from '@/components/evaluator/applicant-profile-panel';
import { ScoreFormPanel } from '@/components/evaluator/score-form-panel';
import type {
  ScoreFormValue,
  ScoreFormValues,
} from '@/components/evaluator/score-input-row';
import { Send, ArrowLeft, Pencil, X } from 'lucide-react';
import { Modal, ModalHeader, ModalFooter } from '@/components/ui/modal';
import {
  SaveStatusIndicator,
  type SaveStatus,
} from '@/components/evaluator/save-status-indicator';
import { SubmitConfirmModal } from '@/components/evaluator/submit-confirm-modal';
import { ResizableSplitPane } from '@/components/evaluator/resizable-split-pane';
import {
  fetchApplicantDetail,
  fetchMyEvaluation,
  saveMyEvaluation,
  submitMyEvaluation,
  updateMyEvaluation,
} from '@/services/evaluation.service';
import { ApiError } from '@/lib/api-client';
import { useDebounce } from '@/lib/use-debounce';
import type {
  EvaluatorApplicantDetail,
  MyEvaluationView,
} from '@/types/evaluation';
import {
  buildInitialValues,
  buildPayload,
  calcTotal,
  emptyValue,
  validateScores,
} from '@/lib/evaluator-score-form';

// ---------- ฟังก์ชันช่วย (แยกไว้ให้อ่านง่าย) ----------

// แปลง error เป็นข้อความไทย
function toThaiError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.statusCode === 404) {
      return 'ไม่พบผู้สมัครหรือรอบนี้ยังไม่เปิดรับการประเมิน';
    }
    if (error.statusCode === 401) {
      return 'กรุณาเข้าสู่ระบบก่อนดำเนินการ';
    }
    return error.message;
  }
  if (
    error instanceof Error &&
    (error.message.includes('fetch') ||
      error.message.includes('network') ||
      error.name === 'TypeError')
  ) {
    return 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ Failed to fetch (เซิร์ฟเวอร์ Backend อาจกำลังเริ่มต้นระบบ กรุณารอสักครู่แล้วลองใหม่)';
  }
  return 'เกิดข้อผิดพลาดในการทำรายการ';
}

// ---------- Component ----------

export default function EvaluatorScoringPage({
  params,
}: {
  params: Promise<{ id: string; applicantId: string }>;
}) {
  const router = useRouter();

  // อ่านค่าจาก URL: roundId + applicantId (params เป็น Promise ใน Next 16 ต้องใช้ use())
  const routeParams = use(params);
  const roundId = parseInt(routeParams.id, 10);
  const applicantId = parseInt(routeParams.applicantId, 10);

  // ข้อมูลหลัก
  const [detail, setDetail] = useState<EvaluatorApplicantDetail | null>(null);
  const [evaluation, setEvaluation] = useState<MyEvaluationView | null>(null);
  const [values, setValues] = useState<ScoreFormValues>({});
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);

  // สถานะบันทึกอัตโนมัติ
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // สถานะส่งผล
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [missingItems, setMissingItems] = useState<string[]>([]);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [navigationWarning, setNavigationWarning] = useState(false);
  const [attemptedSave, setAttemptedSave] = useState(false);

  // Step 10.4 — แก้ไขผลที่ Submit แล้ว (เฉพาะเมื่อ backend คืน canEdit = true)
  const [editMode, setEditMode] = useState(false);
  const [editConfirmModalOpen, setEditConfirmModalOpen] = useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  // refs สำหรับ auto-save
  const dirtyRef = useRef(false);
  const valuesRef = useRef<ScoreFormValues>({});
  const saveFnRef = useRef<() => Promise<boolean>>(async () => true);

  // ค่าที่ debounce 3 วินาที -> ใช้เป็นตัวกระตุ้น auto-save [FR-EVL-08]
  const debouncedValues = useDebounce(values, 3000);

  // ค่าที่โหลดมาเริ่มต้นของ applicant คนนี้
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    dirtyRef.current = false;
    setIsDirty(false);
    setEditMode(false);
    setEditConfirmModalOpen(false);
    setSaveStatus('idle');
    setSubmitError(null);
    setMissingItems([]);
    setSuccessMessage(null);
    setAttemptedSave(false);

    Promise.all([fetchApplicantDetail(applicantId), fetchMyEvaluation(applicantId)])
      .then(([applicantDetail, myEvaluation]) => {
        if (cancelled) return;
        setDetail(applicantDetail);
        setEvaluation(myEvaluation);
        const initialValues = buildInitialValues(myEvaluation.items);
        setValues(initialValues);
        valuesRef.current = initialValues;
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setPageError(toThaiError(error));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [applicantId]);

  // โหมดอ่านอย่างเดียว: ส่งผลแล้ว หรือ Draft ในรอบที่ปิดแล้ว
  // ยกเว้นตอนอยู่ใน edit mode (แก้ผลที่ Submit แล้ว) ซึ่ง backend อนุญาตให้แก้
  const readOnly =
    evaluation !== null &&
    (evaluation.status === 'SUBMITTED' || evaluation.isLocked) &&
    !editMode;
  // แก้ไขได้เฉพาะเมื่อ server คืน canEdit (SUBMITTED + รอบ OPEN)
  const canEdit = evaluation?.canEdit === true && evaluation.status === 'SUBMITTED';
  const items = useMemo(() => evaluation?.items ?? [], [evaluation]);
  const scoreErrors = useMemo(
    () => validateScores(values, items, attemptedSave),
    [values, items, attemptedSave],
  );
  const hasErrors = Object.keys(scoreErrors).length > 0;
  const { total: totalScore, maxTotal } = calcTotal(values, items);

  // เลื่อนหน้าจอไปยังข้อที่มีข้อผิดพลาดหรือยังไม่ได้กรอกข้อแรก พร้อม focus
  const scrollToFirstError = useCallback(
    (currentErrors: Record<number, string>) => {
      const errorIds = Object.keys(currentErrors).map(Number);
      if (errorIds.length === 0) return;
      const firstErrorItem = items.find((it) => errorIds.includes(it.subCriteriaId));
      if (!firstErrorItem) return;

      const subId = firstErrorItem.subCriteriaId;
      const rowEl = document.getElementById(`criteria-row-${subId}`);
      if (rowEl) {
        rowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        rowEl.classList.add('ring-2', 'ring-destructive', 'bg-destructive/10');
        setTimeout(() => {
          rowEl.classList.remove('ring-2', 'ring-destructive', 'bg-destructive/10');
        }, 2500);
      }
      const inputEl =
        (document.getElementById(`score-input-${subId}`) as HTMLInputElement | null) ||
        (document.getElementById(`score-option-${subId}`) as HTMLButtonElement | null) ||
        (document.getElementById(`text-input-${subId}`) as HTMLTextAreaElement | null);
      if (inputEl) {
        inputEl.focus();
      }
    },
    [items],
  );

  // บันทึก (PUT) — คืน true ถ้าผ่าน (รวมกรณีไม่ต้องบันทึก)
  // edit mode: ปิด auto-save ทั้งหมด แก้ได้เฉพาะตอนกด "บันทึกการแก้ไข" (PATCH)
  const doSave = useCallback(async (): Promise<boolean> => {
    if (readOnly || editMode || !dirtyRef.current) return true;
    const formatErrors = validateScores(valuesRef.current, items, false);
    if (Object.keys(formatErrors).length > 0) {
      setSaveStatus('error');
      setSaveError('คะแนนในบางข้อไม่ถูกต้อง กรุณาแก้ไขก่อนบันทึกข้อมูล');
      return false;
    }

    const snapshot = valuesRef.current;
    setSaveStatus('saving');
    setSaveError(null);
    try {
      const result = await saveMyEvaluation(applicantId, buildPayload(snapshot, items));
      setEvaluation(result);
      setSavedAt(
        new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }),
      );
      if (valuesRef.current === snapshot) {
        dirtyRef.current = false;
        setSaveStatus('saved');
      } else {
        setSaveStatus('dirty');
      }
      return true;
    } catch (error) {
      setSaveStatus('error');
      setSaveError(toThaiError(error));
      return false;
    }
  }, [applicantId, items, readOnly, editMode]);

  useEffect(() => {
    saveFnRef.current = doSave;
  });

  // Auto-save: เรียก PUT เมื่อค่าหยุดเปลี่ยน 3 วินาที [FR-EVL-08]
  useEffect(() => {
    saveFnRef.current();
  }, [debouncedValues]);

  // เตือนก่อนปิดหน้า ถ้ายังมีของที่ยังไม่ได้บันทึก
  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (dirtyRef.current) {
        event.preventDefault();
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  // อัปเดตฟอร์ม + เตรียม auto-save (ใช้ร่วมกันทั้งช่องพิมพ์และ dropdown)
  const applyValues = (next: ScoreFormValues) => {
    setValues(next);
    valuesRef.current = next;
    dirtyRef.current = true;
    setIsDirty(true);
    // edit mode ไม่ขยับสถานะ auto-save (ไม่มี auto-save ในโหมดนี้)
    if (!readOnly && !editMode) {
      setSaveStatus('dirty');
      setSaveError(null);
    }
    setEditError(null);
    setSubmitError(null);
    setMissingItems([]);
    setSuccessMessage(null);
  };

  // ผู้ใช้พิมพ์ค่าใหม่ -> อัปเดตฟอร์ม + เตรียม auto-save
  const handleChange = (
    subCriteriaId: number,
    field: keyof ScoreFormValue,
    value: string,
  ) => {
    applyValues({
      ...values,
      [subCriteriaId]: { ...(values[subCriteriaId] ?? emptyValue()), [field]: value },
    });
  };

  // ผู้เลือกตัวเลือกคะแนน -> เก็บ optionId และ score ของตัวเลือกนั้นพร้อมกัน (Feature 1)
  const handleOptionChange = (
    subCriteriaId: number,
    optionId: string,
    score: string,
  ) => {
    applyValues({
      ...values,
      [subCriteriaId]: {
        ...(values[subCriteriaId] ?? emptyValue()),
        optionId,
        score,
      },
    });
  };

  // ปุ่ม "ส่งผลการประเมิน"
  const handleSubmitClick = async () => {
    setAttemptedSave(true);
    setMissingItems([]);
    const validationErrors = validateScores(values, items, true);
    if (Object.keys(validationErrors).length > 0) {
      scrollToFirstError(validationErrors);
      return;
    }
    if (dirtyRef.current) {
      const saved = await doSave();
      if (!saved) {
        return;
      }
    }
    setModalOpen(true);
  };

  // ยืนยันใน modal -> เรียก POST submit
  const handleConfirmSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const result = await submitMyEvaluation(applicantId);
      setEvaluation(result);
      dirtyRef.current = false;
      setSaveStatus('idle');
      setModalOpen(false);
      // นำทางกลับสู่หน้ารายชื่อผู้สมัคร พร้อมแจ้งสถานะส่งผลสำเร็จ
      router.push(`/evaluator/rounds/${roundId}/applicants?submitted=1`);
    } catch (error) {
      setModalOpen(false);
      if (error instanceof ApiError && error.errorCode === 'SCORES_INCOMPLETE') {
        const rawItems = error.params?.items;
        setMissingItems(Array.isArray(rawItems) ? (rawItems as string[]) : []);
        setSubmitError(error.message);
      } else {
        setSubmitError(toThaiError(error));
      }
    } finally {
      setSubmitting(false);
    }
  };

  // =========================================================================
  // Step 10.4 — แก้ไขผลที่ Submit แล้ว (PATCH) เฉพาะเมื่อ canEdit = true
  // ⚠️ Spec deviation: FR-EVL-12 / BR-EVL-09 / BR-EVL-14 (ฝั่ง Evaluator)
  // =========================================================================

  // โหลดผลล่าสุดกลับมา (ใช้ตอนยกเลิก หรือ server ปฏิเสธเพราะรอบปิด/บัญชีถูกปิดใช้งาน)
  const refetchEvaluation = useCallback(async () => {
    const fresh = await fetchMyEvaluation(applicantId);
    setEvaluation(fresh);
    const initialValues = buildInitialValues(fresh.items);
    setValues(initialValues);
    valuesRef.current = initialValues;
    dirtyRef.current = false;
    setIsDirty(false);
    return fresh;
  }, [applicantId]);

  // เข้า edit mode ทันที (auto-save ปิดจนกว่าจะกดบันทึกการแก้ไข)
  const handleStartEdit = () => {
    setEditMode(true);
    setEditError(null);
    setSaveError(null);
    setSaveStatus('idle');
    setAttemptedSave(false);
    setMissingItems([]);
    setSuccessMessage(null);
    dirtyRef.current = false;
    setIsDirty(false);
  };

  // ยกเลิก: ทิ้งค่าใหม่ โหลดของเดิมกลับมา แล้วออกจาก edit mode
  // ถ้าโหลดของเดิมไม่สำเร็จ ต้องอยู่ใน edit mode ต่อเพื่อไม่ให้ค่าที่เห็นกับ DB ไม่ตรงกัน
  const handleCancelEdit = async () => {
    setCancelConfirmOpen(false);
    try {
      await refetchEvaluation();
      setEditMode(false);
      setEditConfirmModalOpen(false);
      setEditError(null);
      setSaveStatus('idle');
    } catch (error) {
      setEditError(toThaiError(error));
    }
  };

  const handleCancelClick = () => {
    if (dirtyRef.current) {
      setCancelConfirmOpen(true);
      return;
    }
    void handleCancelEdit();
  };

  // กดปุ่ม "บันทึกการแก้ไข" -> ตรวจคะแนนครบถ้วนก่อนเปิด Modal สรุปคะแนน
  const handleSaveEditClick = () => {
    if (savingEdit) return;
    setAttemptedSave(true);
    setEditError(null);
    const validationErrors = validateScores(valuesRef.current, items, true);
    if (Object.keys(validationErrors).length > 0) {
      scrollToFirstError(validationErrors);
      return;
    }
    setEditConfirmModalOpen(true);
  };

  // ยืนยันใน Modal -> บันทึกการแก้ไข (PATCH)
  const handleConfirmSaveEdit = async () => {
    if (savingEdit) return;
    setSavingEdit(true);
    try {
      const result = await updateMyEvaluation(
        applicantId,
        buildPayload(valuesRef.current, items),
      );
      setEvaluation(result);
      const freshValues = buildInitialValues(result.items);
      setValues(freshValues);
      valuesRef.current = freshValues;
      dirtyRef.current = false;
      setIsDirty(false);
      setEditMode(false);
      setEditConfirmModalOpen(false);
      setSaveStatus('idle');
      setSuccessMessage('บันทึกการแก้ไขผลการประเมินเรียบร้อยแล้ว');
    } catch (error) {
      setEditConfirmModalOpen(false);
      setEditError(toThaiError(error));
      setMissingItems(
        error instanceof ApiError && error.errorCode === 'SCORES_INCOMPLETE'
          ? Array.isArray(error.params?.items)
            ? (error.params.items as string[])
            : []
          : [],
      );
      // รอบปิด -> โหลดใหม่เพื่อกลับเป็นหน้าอ่านอย่างเดียว
      if (
        error instanceof ApiError &&
        error.errorCode === 'ROUND_CLOSED'
      ) {
        try {
          await refetchEvaluation();
        } catch {
          // refetch ไม่สำเร็จ -> บังคับ read-only ด้วยข้อมูลเดิม เพื่อไม่ให้แก้ต่อ
          setEvaluation((prev) => (prev ? { ...prev, canEdit: false } : prev));
        }
        setEditMode(false);
      }
    } finally {
      setSavingEdit(false);
    }
  };

  // ป้ายสถานะของฉันบนหัวหน้าจอ
  const statusBadge = !evaluation
    ? { label: 'ยังไม่ประเมิน', variant: 'neutral' as const }
    : editMode
      ? { label: 'กำลังแก้ไข', variant: 'draft' as const }
      : evaluation.status === 'SUBMITTED'
        ? { label: 'ส่งแล้ว', variant: 'success' as const }
        : { label: 'ฉบับร่าง', variant: 'draft' as const };

  // ---------- สถานะโหลด ----------
  if (loading) {
    return (
      <div className="flex-1 flex flex-col">
        <PageHeader
          title="กำลังโหลดข้อมูล..."
          backHref={`/evaluator/rounds/${roundId}/applicants`}
          backLabel="กลับหน้ารายชื่อผู้สมัคร"
        />
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-2 space-y-3">
            <div className="animate-pulse h-8 w-2/3 bg-slate-200 rounded" />
            <div className="animate-pulse h-32 bg-slate-200 rounded-xl" />
            <div className="animate-pulse h-64 bg-slate-200 rounded-xl" />
          </div>
          <div className="lg:col-span-3 space-y-3">
            <div className="animate-pulse h-8 w-1/2 bg-slate-200 rounded" />
            <div className="animate-pulse h-24 bg-slate-200 rounded-xl" />
            <div className="animate-pulse h-24 bg-slate-200 rounded-xl" />
            <div className="animate-pulse h-24 bg-slate-200 rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  // ---------- สถานะข้อผิดพลาด (เช่น 404) ----------
  if (pageError !== null || detail === null || evaluation === null) {
    return (
      <div className="flex-1 flex flex-col">
        <PageHeader
          title="หน้าประเมินผล"
          backHref={`/evaluator/rounds/${roundId}/applicants`}
          backLabel="กลับหน้ารายชื่อผู้สมัคร"
        />
        <div className="mt-6 p-6 rounded-xl bg-rose-50 border border-rose-200 text-center">
          <p className="text-sm font-semibold text-rose-700">
            {pageError ?? 'เกิดข้อผิดพลาดในการทำรายการ'}
          </p>
          <a
            href={`/evaluator/rounds/${roundId}/applicants`}
            className="mt-4 inline-flex px-4 py-2 text-sm font-medium rounded-xl border border-rose-300 bg-white text-rose-700 hover:bg-rose-100 transition"
          >
            กลับหน้ารายชื่อผู้สมัคร
          </a>
        </div>
      </div>
    );
  }

  const fullName = `${detail.titlePrefix}${detail.firstName} ${detail.lastName}`.trim();

  return (
    <div className="flex-1 min-h-0 flex flex-col space-y-2 select-none">
      {/* ส่วนหัวหน้าจอประเมินแบบกะทัดรัด (Compact Studio Header Ribbon) */}
      <div className="shrink-0 space-y-2">
        <div className="bg-card/95 backdrop-blur-md border border-border/80 rounded-2xl p-2.5 sm:p-3 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-3">
          {/* ซ้าย: ปุ่มย้อนกลับ + ข้อมูลผู้สมัคร */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={async () => {
                // edit mode: ไม่มี auto-save — ถ้ามีการแก้ไขค้างอยู่ต้องเตือนก่อนออก
                if (editMode) {
                  if (dirtyRef.current) {
                    setNavigationWarning(true);
                    return;
                  }
                  router.push(`/evaluator/rounds/${roundId}/applicants`);
                  return;
                }
                if (dirtyRef.current) {
                  const saved = await doSave();
                  if (!saved) {
                    setNavigationWarning(true);
                    return;
                  }
                }
                router.push(`/evaluator/rounds/${roundId}/applicants`);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground transition shrink-0 shadow-2xs btn-interactive cursor-pointer"
              title="กลับหน้ารายชื่อผู้สมัคร"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-muted-foreground" />
              <span className="hidden sm:inline">รายชื่อ</span>
            </button>

            <div className="h-5 w-px bg-border/80 hidden sm:block" />

            <div className="min-w-0 truncate">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-bold text-foreground truncate">
                  {fullName}
                </h1>
                <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-muted text-muted-foreground border border-border/60">
                  {detail.studentCode}
                </span>
                <span className="text-xs text-muted-foreground truncate hidden md:inline">
                  คณะ{detail.faculty}
                </span>
              </div>
            </div>
          </div>

          {/* ขวา: Studio Status Capsule (Auto-Save, Live Score, Status) + ปุ่มแก้ไขด่วน */}
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap justify-end shrink-0">
            {readOnly && canEdit && (
              <button
                type="button"
                onClick={handleStartEdit}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 transition shadow-2xs cursor-pointer btn-interactive"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>แก้ไขผลการประเมิน</span>
              </button>
            )}

            <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-muted/40 border border-border/80 shadow-2xs backdrop-blur-sm">
              {/* 1. สถานะการบันทึกอัตโนมัติ หรือ สถานะแก้ไขที่ยังไม่บันทึก */}
              {!readOnly && !editMode && saveStatus !== 'idle' && (
                <>
                  <SaveStatusIndicator status={saveStatus} savedAt={savedAt} />
                  <div className="h-3.5 w-px bg-border/80" />
                </>
              )}
              {editMode && isDirty && (
                <>
                  <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
                    มีการแก้ไขที่ยังไม่บันทึก
                  </span>
                  <div className="h-3.5 w-px bg-border/80" />
                </>
              )}

              {/* 2. คะแนนรวม */}
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-muted-foreground font-medium">คะแนนรวม:</span>
                <span className="font-mono font-bold text-sm sm:text-base text-primary">
                  {readOnly && evaluation.status === 'SUBMITTED' && evaluation.totalScore !== null
                    ? evaluation.totalScore
                    : totalScore}
                </span>
                <span className="font-mono text-muted-foreground text-xs">/ {maxTotal}</span>
              </div>

              {/* เส้นคั่น */}
              <div className="h-3.5 w-px bg-border/80" />

              {/* 3. ฉบับ (ฉบับร่าง / ส่งแล้ว) */}
              <StatusBadge label={statusBadge.label} variant={statusBadge.variant} />
            </div>
          </div>
        </div>

        {/* แบนเนอร์แจ้งเตือนสถานะต่าง ๆ แบบ Inline Alert (ไม่เด้ง Popup) */}
        {navigationWarning && (
          <Alert
            variant="warning"
            title="มีข้อมูลที่ยังไม่ได้บันทึก"
            onClose={() => setNavigationWarning(false)}
          >
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <span>
                {editMode
                  ? 'คุณกำลังแก้ไขผลการประเมินที่ส่งแล้ว หากออกจากหน้านี้ การแก้ไขที่ยังไม่บันทึกจะถูกทิ้ง'
                  : 'การบันทึกร่างยังไม่สำเร็จ หากออกจากหน้านี้ ข้อมูลล่าสุดอาจไม่ได้รับการบันทึก'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setNavigationWarning(false)}
                  className="px-3 py-1 text-xs font-medium rounded-lg border border-amber-300 bg-white hover:bg-amber-50 text-amber-900 transition cursor-pointer"
                >
                  แก้ไขต่อ
                </button>
                <button
                  type="button"
                  onClick={() => router.push(`/evaluator/rounds/${roundId}/applicants`)}
                  className="px-3 py-1 text-xs font-medium rounded-lg bg-amber-600 hover:bg-amber-700 text-white transition cursor-pointer"
                >
                  ยืนยันกลับหน้ารายชื่อ
                </button>
              </div>
            </div>
          </Alert>
        )}

        {successMessage && (
          <Alert variant="success" onClose={() => setSuccessMessage(null)}>
            <div className="space-y-0.5">
              <span className="font-semibold">{successMessage}</span>
              {evaluation.submittedAt && (
                <span className="block text-xs opacity-80">
                  ส่งผลเมื่อ {new Date(evaluation.submittedAt).toLocaleString('th-TH')}
                </span>
              )}
            </div>
          </Alert>
        )}

        {editMode && evaluation.status === 'SUBMITTED' && (
          <Alert variant="warning">
            ✏️ กำลังแก้ไขผลการประเมินที่ส่งแล้ว — ปิดการบันทึกอัตโนมัติ
            กด &quot;บันทึกการแก้ไข&quot; เพื่อยืนยัน หรือ &quot;ยกเลิก&quot; เพื่อทิ้งการแก้ไข
          </Alert>
        )}

        {readOnly && evaluation.status === 'SUBMITTED' && (
          <Alert variant="info">
            {canEdit ? '✓ ' : '🔒 '}
            ส่งผลการประเมินแล้ว
            {evaluation.submittedAt &&
              ` เมื่อ ${new Date(evaluation.submittedAt).toLocaleString('th-TH')}`}
            {canEdit
              ? ' — สามารถกด "แก้ไขผลการประเมิน" เพื่อปรับคะแนนได้ตราบที่รอบทุนยังเปิดอยู่'
              : ' — ไม่สามารถแก้ไขได้'}
          </Alert>
        )}

        {editError && (
          <Alert
            variant="destructive"
            title="บันทึกการแก้ไขไม่สำเร็จ"
            onClose={() => setEditError(null)}
          >
            <div className="flex flex-col gap-1">
              <span>{editError}</span>
              {missingItems.length > 0 && (
                <span className="text-xs opacity-80">
                  หัวข้อที่ยังไม่มีคะแนน: {missingItems.join(', ')}
                </span>
              )}
            </div>
          </Alert>
        )}

        {readOnly && evaluation.isLocked && (
          <Alert variant="warning">
            รอบทุนนี้ปิดการประเมินแล้ว ไม่สามารถแก้ไขหรือส่งผลการประเมินเพิ่มเติมได้
          </Alert>
        )}

        {saveError && saveStatus === 'error' && (
          <Alert
            variant="destructive"
            title="บันทึกข้อมูลไม่สำเร็จ"
            onClose={() => setSaveError(null)}
          >
            <div className="flex flex-col gap-1">
              <span>{saveError}</span>
              <span className="text-xs opacity-80">
                ระบบจะพยายามบันทึกใหม่อีกครั้งอัตโนมัติเมื่อท่านแก้ไขข้อมูลให้ถูกต้อง
              </span>
            </div>
          </Alert>
        )}
      </div>

      {/* Main Studio Workspace: Resizable Split Pane พร้อม Focus Mode */}
      <div className="flex-1 min-h-0 flex flex-col">
        <ResizableSplitPane
          leftTitle="ข้อมูลผู้สมัคร"
          rightTitle="แบบประเมินคะแนน"
          leftContent={<ApplicantProfilePanel detail={detail} />}
          rightContent={
            <div className="h-full flex flex-col min-h-0">
              <div className="flex-1 min-h-0 overflow-y-auto pr-1 lg:pr-2 space-y-4 custom-scrollbar">
                <ScoreFormPanel
                  items={items}
                  values={values}
                  scoreErrors={scoreErrors}
                  readOnly={readOnly}
                  totalScore={totalScore}
                  maxTotal={maxTotal}
                  onChange={handleChange}
                  onOptionChange={handleOptionChange}
                />

                {/* คะแนนรวมสุดท้ายหลังส่งผล */}
                {readOnly && evaluation.status === 'SUBMITTED' && evaluation.totalScore !== null && (
                  <div className="flex items-center justify-between px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-xl text-sm">
                    <span className="font-semibold text-emerald-800">คะแนนรวมสุดท้าย</span>
                    <span className="font-bold font-mono text-emerald-800">
                      {evaluation.totalScore}{' '}
                      <span className="text-sm font-normal">/ {maxTotal}</span>
                    </span>
                  </div>
                )}
              </div>

              {/* แถบปุ่มส่งผล (ตรึงล่างฝั่งขวา) */}
              {!readOnly && !editMode && (
                <div className="shrink-0 pt-2.5">
                  <div className="p-3 bg-card/95 backdrop-blur-md border border-border/80 rounded-2xl shadow-sm flex items-center justify-end">
                    <button
                      type="button"
                      onClick={handleSubmitClick}
                      disabled={submitting || saveStatus === 'saving'}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer btn-interactive"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>ส่งผลการประเมิน</span>
                    </button>
                  </div>
                </div>
              )}

              {/* edit mode: บันทึกการแก้ไข (PATCH) / ยกเลิก */}
              {editMode && (
                <div className="shrink-0 pt-2.5">
                  <div className="p-3 bg-card/95 backdrop-blur-md border border-border/80 rounded-2xl shadow-sm flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={handleCancelClick}
                      disabled={savingEdit}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-border bg-background hover:bg-muted transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer btn-interactive"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>ยกเลิก</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveEditClick}
                      disabled={savingEdit}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer btn-interactive"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{savingEdit ? 'กำลังบันทึก...' : 'บันทึกการแก้ไข'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* หน้าอ่านอย่างเดียว + canEdit: เปิดโหมดแก้ไข */}
              {readOnly && canEdit && (
                <div className="shrink-0 pt-2.5">
                  <div className="p-3 bg-card/95 backdrop-blur-md border border-border/80 rounded-2xl shadow-sm flex items-center justify-end">
                    <button
                      type="button"
                      onClick={handleStartEdit}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 transition shadow-2xs cursor-pointer btn-interactive"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>แก้ไขผลการประเมิน</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          }
        />
      </div>

      {/* Modal ยืนยันส่งผล / ยืนยันบันทึกการแก้ไข */}
      <SubmitConfirmModal
        isOpen={modalOpen || editConfirmModalOpen}
        mode={editConfirmModalOpen ? 'edit' : 'submit'}
        previousTotalScore={evaluation.totalScore}
        onClose={() => {
          if (editConfirmModalOpen) {
            setEditConfirmModalOpen(false);
          } else {
            setModalOpen(false);
          }
        }}
        onConfirm={editConfirmModalOpen ? handleConfirmSaveEdit : handleConfirmSubmit}
        applicantName={fullName}
        studentCode={detail.studentCode}
        faculty={detail.faculty}
        totalScore={totalScore}
        maxTotal={maxTotal}
        submitting={editConfirmModalOpen ? savingEdit : submitting}
        items={items}
        values={values}
        onJumpToCriteria={(id) => {
          const el = document.getElementById(`criteria-row-${id}`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.classList.add('ring-2', 'ring-red-500', 'bg-red-50/60');
            setTimeout(() => {
              el.classList.remove('ring-2', 'ring-red-500', 'bg-red-50/60');
            }, 2500);
          }
        }}
      />

      {/* Dialog ยืนยันการทิ้งการแก้ไข (NFR-USB-05) */}
      <Modal
        isOpen={cancelConfirmOpen}
        onClose={() => setCancelConfirmOpen(false)}
        size="sm"
      >
        <ModalHeader
          title="ยกเลิกการแก้ไข?"
          subtitle="ค่าที่แก้ไว้จะถูกทิ้งและกลับไปใช้ค่าที่บันทึกไว้ล่าสุด"
          icon={X}
          onClose={() => setCancelConfirmOpen(false)}
        />
        <ModalFooter>
          <button
            type="button"
            onClick={() => setCancelConfirmOpen(false)}
            className="px-4 py-2 text-xs font-semibold rounded-xl border border-border bg-background hover:bg-muted transition cursor-pointer"
          >
            แก้ไขต่อ
          </button>
          <button
            type="button"
            onClick={() => void handleCancelEdit()}
            className="px-4 py-2 text-xs font-semibold rounded-xl bg-destructive text-white hover:bg-destructive/90 transition cursor-pointer"
          >
            ทิ้งการแก้ไข
          </button>
        </ModalFooter>
      </Modal>
    </div>
  );
}
