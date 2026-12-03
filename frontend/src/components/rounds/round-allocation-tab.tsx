'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Banknote,
  Search,
  CheckCircle2,
  AlertCircle,
  Lock,
  Edit2,
  RotateCcw,
  Verified,
  Save,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { Select, Alert } from '@/components/ui';
import { CustomSelect } from '@/components/ui/select';
import { fetchRoundEvaluationResults } from '@/services/evaluation-results.service';
import {
  fetchAllocationSummary,
  updateRoundQuota,
  saveAllocations,
  finalizeAllocation,
  reopenAllocation,
  updateAllocationAmountOptions,
} from '@/services/allocation.service';
import type {
  AllocationAmountOption,
  AllocationSummaryData,
  AllocationApplicantItem,
} from '@/types/allocation';
import { BudgetBarometer } from '@/components/allocation/budget-barometer';
import { SetBudgetModal } from '@/components/allocation/set-budget-modal';
import { AmountOptionsModal } from '@/components/allocation/amount-options-modal';
import { ApplicantDetailModal } from '@/components/allocation/applicant-detail-modal';
import { FinalizeModal } from '@/components/allocation/finalize-modal';
import { AllocationTable } from '@/components/allocation/allocation-table';
import { useDebounce } from '@/lib/use-debounce';

interface RoundAllocationTabProps {
  roundId: number;
  roundStatus: string;
}

export function RoundAllocationTab({
  roundId,
  roundStatus,
}: RoundAllocationTabProps) {
  const [loadingData, setLoadingData] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  const [summary, setSummary] = useState<AllocationSummaryData | null>(null);
  const [items, setItems] = useState<AllocationApplicantItem[]>([]);

  // Filter, Search & Pagination (20 per page)
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounce(searchTerm, 300);
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'AWARDED' | 'NOT_AWARDED' | 'UNDECIDED'
  >('ALL');
  const [page, setPage] = useState(1);

  // Multi-select checkboxes
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  // Modals
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [amountOptionsModalOpen, setAmountOptionsModalOpen] = useState(false);
  const [selectedApplicant, setSelectedApplicant] =
    useState<AllocationApplicantItem | null>(null);
  const [applicantModalOpen, setApplicantModalOpen] = useState(false);
  const [finalizeModalOpen, setFinalizeModalOpen] = useState(false);
  const [finalizeMode, setFinalizeMode] = useState<'finalize' | 'reopen'>(
    'finalize',
  );

  // Auto-allocate by rank modal
  const [showAutoFillModal, setShowAutoFillModal] = useState(false);
  const [autoAmountPerHead, setAutoAmountPerHead] = useState<number | ''>('');
  const [autoMaxRecipients, setAutoMaxRecipients] = useState<number>(5);

  const [savingChanges, setSavingChanges] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const isClosedRound = roundStatus === 'CLOSED';

  const loadAllocationData = useCallback(async () => {
    if (!isClosedRound) return;
    try {
      setLoadingData(true);
      setError(null);
      setSaveSuccess(null);
      setHasUnsavedChanges(false);
      setSelectedIds([]);

      const res = await fetchAllocationSummary(roundId);
      let summaryData = res.data;

      if (!summaryData.allocations || summaryData.allocations.length === 0) {
        try {
          const evalRes = await fetchRoundEvaluationResults(roundId, {
            limit: 100,
          });
          if (evalRes.data?.items && evalRes.data.items.length > 0) {
            const defaultAllocations: AllocationApplicantItem[] =
              evalRes.data.items.map((app, idx) => ({
                id: app.applicantId,
                applicantId: app.applicantId,
                studentCode: app.studentCode,
                titlePrefix: app.titlePrefix || '',
                firstName: app.firstName,
                lastName: app.lastName,
                faculty: app.faculty,
                major: app.major,
                studyYear: app.studyYear,
                gpa: app.gpa,
                finalScore: app.finalScore.average,
                rank: app.rank || idx + 1,
                isAwarded: false,
                isDecided: false,
                amount: 0,
                maskedCitizenId: '1-4099-xxxxx-xx-x',
                phone: '081-xxx-xxxx',
                email: `${app.studentCode.toLowerCase()}@kkumail.com`,
              }));
            summaryData = {
              ...summaryData,
              allocations: defaultAllocations,
            };
          }
        } catch {
          // ignore evaluation results error
        }
      }

      setSummary(summaryData);
      setItems(summaryData.allocations || []);
      if (
        summaryData.maxRecipients !== null &&
        summaryData.maxRecipients !== undefined
      ) {
        setAutoMaxRecipients(summaryData.maxRecipients);
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'เกิดข้อผิดพลาดในการโหลดข้อมูลการจัดสรร',
      );
    } finally {
      setLoadingData(false);
    }
  }, [roundId, isClosedRound]);

  useEffect(() => {
    void loadAllocationData();
  }, [loadAllocationData]);

  // ล้างการเลือกเมื่อค้นหาหรือเปลี่ยนตัวกรอง
  useEffect(() => {
    setSelectedIds([]);
    setPage(1);
  }, [debouncedSearch, statusFilter]);

  const currentTotalBudget = summary?.totalBudget ?? 0;
  const currentMaxRecipients = summary?.maxRecipients ?? null;
  const currentAllocatedAmount = useMemo(() => {
    return items.reduce(
      (acc, cur) => (cur.isAwarded ? acc + (cur.amount || 0) : acc),
      0,
    );
  }, [items]);
  const currentRemainingBudget = currentTotalBudget - currentAllocatedAmount;
  const currentRecipientsCount = useMemo(() => {
    return items.filter((cur) => cur.isAwarded).length;
  }, [items]);

  const isOverQuota =
    currentMaxRecipients !== null &&
    currentRecipientsCount > currentMaxRecipients;
  const hasUndecidedItems = useMemo(
    () => items.some((it) => !it.isDecided),
    [items],
  );
  const isFinalized = summary?.status === 'FINALIZED';
  const amountOptions = useMemo(
    () => summary?.amountOptions ?? [],
    [summary?.amountOptions],
  );

  // เปลี่ยนค่า Dropdown (ซิงค์กับแถวที่ติ๊กเลือกไว้ทั้งหมดหากแถวนั้นถูกเลือกอยู่)
  const handleAmountChange = (applicantId: number, selectedAmount: number) => {
    if (isFinalized) return;
    const cleanNum = Math.max(0, selectedAmount);
    const nextAwarded = cleanNum > 0;
    const syncMultiple =
      selectedIds.includes(applicantId) && selectedIds.length > 0;
    const targetSet = syncMultiple ? new Set(selectedIds) : new Set([applicantId]);

    setItems((prev) =>
      prev.map((item) => {
        if (targetSet.has(item.applicantId)) {
          return {
            ...item,
            isDecided: true,
            isAwarded: nextAwarded,
            amount: nextAwarded ? cleanNum : 0,
          };
        }
        return item;
      }),
    );
    setHasUnsavedChanges(true);
  };

  const handleToggleSelect = (applicantId: number) => {
    setSelectedIds((prev) =>
      prev.includes(applicantId)
        ? prev.filter((id) => id !== applicantId)
        : [...prev, applicantId],
    );
  };

  const handleToggleSelectPage = (
    pageApplicantIds: number[],
    selectAll: boolean,
  ) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of pageApplicantIds) {
        if (selectAll) next.add(id);
        else next.delete(id);
      }
      return Array.from(next);
    });
  };

  const handleSaveChanges = async () => {
    if (isFinalized || items.length === 0) return;
    if (isOverQuota) {
      setError(
        `จำนวนผู้ได้รับทุน (${currentRecipientsCount} คน) เกินจำนวนทุนที่กำหนดไว้ (${currentMaxRecipients} ทุน)`,
      );
      return;
    }
    if (currentRemainingBudget < 0) {
      setError('ยอดเงินที่จัดสรรเกินเพดานงบประมาณรวม กรุณาปรับลดยอดเงินก่อนบันทึก');
      return;
    }

    // รายการใดที่ยังไม่ได้เลือกให้รับทุน ให้เปลี่ยนเป็น "ไม่ให้รับทุน" อัตโนมัติ
    const normalizedItems = items.map((it) =>
      it.isDecided
        ? it
        : { ...it, isDecided: true, isAwarded: false, amount: 0 },
    );

    setSavingChanges(true);
    setError(null);
    try {
      const payload = normalizedItems.map((it) => ({
        applicantId: it.applicantId,
        isAwarded: it.isAwarded,
        amount: it.isAwarded ? it.amount : 0,
      }));
      await saveAllocations(roundId, payload);
      setItems(normalizedItems);
      setSaveSuccess('บันทึกผลการจัดสรรทุนเรียบร้อยแล้ว');
      setHasUnsavedChanges(false);
      setTimeout(() => setSaveSuccess(null), 3000);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกผลการจัดสรรได้',
      );
    } finally {
      setSavingChanges(false);
    }
  };

  const handleConfirmQuota = async (
    newBudget: number,
    newMaxRecipients?: number,
  ) => {
    setError(null);
    const res = await updateRoundQuota(roundId, {
      totalBudget: newBudget,
      ...(newMaxRecipients !== undefined
        ? { maxRecipients: newMaxRecipients }
        : {}),
    });
    setSummary((prev) =>
      prev
        ? {
            ...prev,
            totalBudget: res.data.totalBudget,
            maxRecipients: res.data.maxRecipients,
          }
        : res.data,
    );
    setSaveSuccess('บันทึกงบประมาณและจำนวนทุนสูงสุดสำเร็จ');
    setTimeout(() => setSaveSuccess(null), 3000);
  };

  const handleConfirmFinalize = async () => {
    setError(null);
    if (finalizeMode === 'finalize') {
      if (hasUnsavedChanges || hasUndecidedItems) {
        await handleSaveChanges();
      }
      await finalizeAllocation(roundId);
      setSummary((prev) =>
        prev ? { ...prev, status: 'FINALIZED' } : null,
      );
      setSaveSuccess(
        'ยืนยันผลการจัดสรรสำเร็จ และล็อกการแก้ไขเรียบร้อยแล้ว',
      );
    } else {
      await reopenAllocation(roundId);
      setSummary((prev) => (prev ? { ...prev, status: 'EDITING' } : null));
      setSaveSuccess('ปลดล็อกการแก้ไขผลการจัดสรรเรียบร้อยแล้ว');
    }
    setTimeout(() => setSaveSuccess(null), 3000);
  };

  const handleSaveAmountOptions = async (options: AllocationAmountOption[]) => {
    const res = await updateAllocationAmountOptions(roundId, options);
    setSummary((prev) =>
      prev ? { ...prev, amountOptions: res.data.amountOptions } : res.data,
    );
    setSaveSuccess('บันทึกตัวเลือกจำนวนเงินทุนเรียบร้อยแล้ว');
    setTimeout(() => setSaveSuccess(null), 3000);
  };

  const handleApplyAutoFill = () => {
    if (isFinalized || autoAmountPerHead === '' || autoAmountPerHead <= 0) {
      return;
    }
    const perHead = Number(autoAmountPerHead);
    const cappedMax =
      currentMaxRecipients !== null
        ? Math.min(autoMaxRecipients, currentMaxRecipients)
        : autoMaxRecipients;
    const sorted = [...items].sort((a, b) => a.rank - b.rank);
    let remaining = currentTotalBudget;
    let count = 0;

    const updated = sorted.map((applicant) => {
      if (count < cappedMax && remaining >= perHead) {
        remaining -= perHead;
        count++;
        return {
          ...applicant,
          isDecided: true,
          isAwarded: true,
          amount: perHead,
        };
      } else {
        return {
          ...applicant,
          isDecided: true,
          isAwarded: false,
          amount: 0,
        };
      }
    });

    setItems(updated);
    setHasUnsavedChanges(true);
    setShowAutoFillModal(false);
    setSaveSuccess(
      `จัดสรรให้อันดับ 1 ถึง ${count} คนละ ${perHead.toLocaleString()} บาท เรียบร้อยแล้ว (อย่าลืมกดบันทึก)`,
    );
    setTimeout(() => setSaveSuccess(null), 4000);
  };

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const matchSearch =
        debouncedSearch === '' ||
        item.studentCode.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
        item.firstName.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
        item.lastName.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
        item.faculty.toLowerCase().includes(debouncedSearch.toLowerCase());

      const matchStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'AWARDED' && item.isAwarded) ||
        (statusFilter === 'NOT_AWARDED' && !item.isAwarded && item.isDecided) ||
        (statusFilter === 'UNDECIDED' && !item.isDecided);

      return matchSearch && matchStatus;
    });
  }, [items, debouncedSearch, statusFilter]);

  if (!isClosedRound) {
    return (
      <div className="bg-card border border-border rounded-2xl p-10 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h3 className="text-lg font-bold text-foreground">
          ยังไม่สามารถดำเนินการจัดสรรทุนได้
        </h3>
        <p className="text-sm text-muted-foreground max-w-md mx-auto">
          การจัดสรรทุนการศึกษาจะเปิดใช้งานเมื่อรอบทุนอยู่ในสถานะ{' '}
          <span className="font-semibold text-foreground">
            ปิดรับการประเมิน (CLOSED)
          </span>{' '}
          แล้วเท่านั้น
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <BudgetBarometer
        totalBudget={currentTotalBudget}
        allocatedAmount={currentAllocatedAmount}
        remainingBudget={currentRemainingBudget}
        recipientsCount={currentRecipientsCount}
        maxRecipients={currentMaxRecipients}
      />

      {error && (
        <div className="p-3.5 rounded-xl bg-destructive/10 border border-destructive/20 text-sm text-destructive flex items-center gap-2.5 animate-in fade-in duration-150">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {saveSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2.5 animate-in fade-in duration-150">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{saveSuccess}</span>
        </div>
      )}

      {/* Action Toolbar */}
      <div className="bg-card border border-border rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="ค้นหาชื่อ, รหัสนักศึกษา, คณะ..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-input bg-background/50 focus:bg-background focus:outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
            />
          </div>

          <div className="w-48">
            <Select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(
                  e.target.value as
                    | 'ALL'
                    | 'AWARDED'
                    | 'NOT_AWARDED'
                    | 'UNDECIDED',
                )
              }
            >
              <option value="ALL">ผู้สมัครทั้งหมด</option>
              <option value="AWARDED">ได้รับทุนแล้ว</option>
              <option value="NOT_AWARDED">ไม่ให้รับทุน</option>
              <option value="UNDECIDED">ยังไม่เลือก</option>
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAmountOptionsModalOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-foreground bg-background hover:bg-muted border border-border rounded-xl transition-colors"
          >
            <Banknote className="w-4 h-4 text-primary" />
            <span>ตัวเลือกเงินทุน ({amountOptions.length})</span>
          </button>

          {!isFinalized && (
            <button
              type="button"
              onClick={() => setBudgetModalOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-muted hover:bg-muted/80 border border-border rounded-xl transition-colors"
            >
              <Edit2 className="w-4 h-4 text-muted-foreground" />
              <span>แก้ไขงบ / จำนวนทุน</span>
            </button>
          )}

          {!isFinalized && (
            <>
              <button
                type="button"
                onClick={() => setShowAutoFillModal(true)}
                disabled={currentTotalBudget === 0}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-amber-700 dark:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>จัดสรรตามอันดับ</span>
              </button>

              <button
                type="button"
                onClick={handleSaveChanges}
                disabled={
                  savingChanges ||
                  (!hasUnsavedChanges && !hasUndecidedItems) ||
                  currentRemainingBudget < 0 ||
                  isOverQuota
                }
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-primary hover:bg-primary/90 rounded-xl shadow-xs transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {savingChanges ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>บันทึกการจัดสรร</span>
              </button>
            </>
          )}

          {isFinalized ? (
            <button
              type="button"
              onClick={() => {
                setFinalizeMode('reopen');
                setFinalizeModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-amber-700 dark:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 rounded-xl transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>ปลดล็อกแก้ไข</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setFinalizeMode('finalize');
                setFinalizeModalOpen(true);
              }}
              disabled={
                currentAllocatedAmount === 0 ||
                currentRemainingBudget < 0 ||
                isOverQuota
              }
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Verified className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>ยืนยันจัดสรรสำเร็จ</span>
            </button>
          )}
        </div>
      </div>

      {amountOptions.length === 0 && (
        <Alert
          variant="warning"
          className="flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            รอบทุนนี้ยังไม่ได้กำหนดตัวเลือกจำนวนเงินทุนสำหรับ Dropdown
            กรุณากำหนดตัวเลือกก่อนจัดสรร
          </span>
          <button
            type="button"
            onClick={() => setAmountOptionsModalOpen(true)}
            className="px-3 py-1 text-xs font-semibold rounded-lg bg-amber-600 text-white hover:bg-amber-700 transition"
          >
            กำหนดตัวเลือกเงินทุน
          </button>
        </Alert>
      )}

      {loadingData ? (
        <div className="bg-card border border-border rounded-2xl p-12 text-center text-muted-foreground">
          <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2 text-primary" />
          <p className="text-sm">กำลังโหลดข้อมูลผู้สมัครและผลการประเมิน...</p>
        </div>
      ) : (
        <AllocationTable
          items={filteredItems}
          amountOptions={amountOptions}
          selectedIds={selectedIds}
          isFinalized={isFinalized}
          page={page}
          onPageChange={setPage}
          onToggleSelect={handleToggleSelect}
          onToggleSelectPage={handleToggleSelectPage}
          onClearSelection={() => setSelectedIds([])}
          onAmountChange={handleAmountChange}
          onViewApplicant={(applicant) => {
            setSelectedApplicant(applicant);
            setApplicantModalOpen(true);
          }}
        />
      )}

      <SetBudgetModal
        isOpen={budgetModalOpen}
        onClose={() => setBudgetModalOpen(false)}
        onConfirm={handleConfirmQuota}
        currentBudget={currentTotalBudget}
        currentMaxRecipients={currentMaxRecipients}
        minAllowedBudget={currentAllocatedAmount}
        minAllowedRecipients={currentRecipientsCount}
        isEditing={true}
      />

      <ApplicantDetailModal
        applicant={selectedApplicant}
        isOpen={applicantModalOpen}
        onClose={() => {
          setApplicantModalOpen(false);
          setSelectedApplicant(null);
        }}
      />

      <FinalizeModal
        isOpen={finalizeModalOpen}
        onClose={() => setFinalizeModalOpen(false)}
        onConfirm={handleConfirmFinalize}
        mode={finalizeMode}
        totalBudget={currentTotalBudget}
        allocatedAmount={currentAllocatedAmount}
        remainingBudget={currentRemainingBudget}
        recipientsCount={currentRecipientsCount}
      />

      <AmountOptionsModal
        isOpen={amountOptionsModalOpen}
        onClose={() => setAmountOptionsModalOpen(false)}
        onSave={handleSaveAmountOptions}
        initialOptions={amountOptions}
      />

      {/* Auto-fill Modal */}
      {showAutoFillModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-card border border-border rounded-2xl shadow-xl w-full max-w-md p-6 animate-spring-pop space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-foreground">
                  จัดสรรทุนอัตโนมัติตามอันดับ
                </h3>
                <p className="text-xs text-muted-foreground">
                  กำหนดจำนวนเงินต่อทุนและจำนวนผู้รับทุนตามลำดับผลคะแนน
                </p>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <div>
                <label className="text-xs font-medium text-foreground block mb-1">
                  จำนวนเงินต่อทุน (บาท)
                </label>
                <CustomSelect<number | ''>
                  value={autoAmountPerHead}
                  onChange={(next) => setAutoAmountPerHead(next)}
                  placeholder="กรุณาเลือกจำนวนเงิน"
                  options={amountOptions.map((opt) => ({
                    value: opt.amount as number | '',
                    label: `${opt.amount.toLocaleString()} บาท`,
                  }))}
                  className="w-full"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-foreground block mb-1">
                  จำนวนผู้รับทุนสูงสุด (คน)
                  {currentMaxRecipients !== null && (
                    <span className="text-muted-foreground ml-1">
                      (สูงสุด {currentMaxRecipients} ทุน)
                    </span>
                  )}
                </label>
                <input
                  type="number"
                  min={1}
                  max={
                    currentMaxRecipients !== null
                      ? Math.min(items.length, currentMaxRecipients)
                      : items.length
                  }
                  value={autoMaxRecipients}
                  onChange={(e) => setAutoMaxRecipients(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-input bg-background font-mono"
                />
              </div>

              <div className="p-3 rounded-xl bg-muted/60 text-xs text-muted-foreground space-y-1">
                <div className="flex justify-between">
                  <span>งบประมาณที่จะใช้:</span>
                  <span className="font-mono font-medium text-foreground">
                    {((Number(autoAmountPerHead) || 0) * autoMaxRecipients).toLocaleString()}{' '}
                    บาท
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>งบประมาณรวมที่มี:</span>
                  <span className="font-mono font-medium text-foreground">
                    {currentTotalBudget.toLocaleString()} บาท
                  </span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAutoFillModal(false)}
                className="px-4 py-2 text-sm text-muted-foreground hover:bg-muted rounded-xl transition-colors"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleApplyAutoFill}
                disabled={
                  autoAmountPerHead === '' ||
                  Number(autoAmountPerHead) <= 0 ||
                  Number(autoAmountPerHead) * autoMaxRecipients >
                    currentTotalBudget ||
                  (currentMaxRecipients !== null &&
                    autoMaxRecipients > currentMaxRecipients)
                }
                className="px-4 py-2 text-sm font-medium text-white bg-primary hover:bg-primary/90 rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                ยืนยันการจัดสรร
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
