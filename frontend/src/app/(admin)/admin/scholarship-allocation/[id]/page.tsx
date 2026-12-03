/**
 * หน้าจอการจัดสรรทุนการศึกษารายรอบ (Scholarship Allocation Detail Workspace)
 * Route: /admin/scholarship-allocation/[id]
 */
'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  Banknote,
  Search,
  Lock,
  Edit2,
  RotateCcw,
  Verified,
  Save,
  Loader2,
  ArrowLeft,
} from 'lucide-react';
import {
  Alert,
  Button,
  Card,
  Input,
  PageHeader,
  Select,
  StatusBadge,
} from '@/components/ui';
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

export default function ScholarshipAllocationDetailPage() {
  const params = useParams();
  const roundId = Number(params?.id);

  const [loadingData, setLoadingData] = useState(true);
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

  const [savingChanges, setSavingChanges] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const loadAllocationData = useCallback(async () => {
    if (!roundId || Number.isNaN(roundId)) return;
    try {
      setLoadingData(true);
      setError(null);
      setSaveSuccess(null);
      setHasUnsavedChanges(false);
      setSelectedIds([]);

      const res = await fetchAllocationSummary(roundId);
      let summaryData = res.data;

      if (summaryData.allocations.length === 0) {
        try {
          const firstEvalRes = await fetchRoundEvaluationResults(roundId, {
            page: 1,
            limit: 100,
          });
          const allEvalItems = [...(firstEvalRes.data?.items ?? [])];
          const totalPages = firstEvalRes.meta?.totalPages ?? 1;
          if (totalPages > 1) {
            const remainingPages = await Promise.all(
              Array.from({ length: totalPages - 1 }, (_, i) =>
                fetchRoundEvaluationResults(roundId, {
                  page: i + 2,
                  limit: 100,
                }),
              ),
            );
            remainingPages.forEach((pageRes) => {
              if (pageRes.data?.items) {
                allEvalItems.push(...pageRes.data.items);
              }
            });
          }

          if (allEvalItems.length > 0) {
            const defaultAllocations: AllocationApplicantItem[] =
              allEvalItems.map((app, idx) => ({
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
          // ignore evaluation results load error
        }
      }

      setSummary(summaryData);
      setItems(summaryData.allocations);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'เกิดข้อผิดพลาดในการโหลดข้อมูลการจัดสรร',
      );
    } finally {
      setLoadingData(false);
    }
  }, [roundId]);

  useEffect(() => {
    void loadAllocationData();
  }, [loadAllocationData]);

  // ล้างการเลือกเมื่อค้นหาหรือเปลี่ยนตัวกรอง เพื่อป้องกันการซิงค์ทับแถวที่ถูกซ่อน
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
    if (!roundId || isFinalized || items.length === 0) return;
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

  const handleSaveQuota = async (
    newBudget: number,
    newMaxRecipients?: number,
  ) => {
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

  const handleSaveAmountOptions = async (options: AllocationAmountOption[]) => {
    const res = await updateAllocationAmountOptions(roundId, options);
    setSummary((prev) =>
      prev ? { ...prev, amountOptions: res.data.amountOptions } : res.data,
    );
    setSaveSuccess('บันทึกตัวเลือกจำนวนเงินทุนเรียบร้อยแล้ว');
    setTimeout(() => setSaveSuccess(null), 3000);
  };

  const handleFinalizeOrReopen = async () => {
    if (finalizeMode === 'finalize') {
      if (hasUnsavedChanges || hasUndecidedItems) {
        await handleSaveChanges();
      }
      await finalizeAllocation(roundId);
      setSummary((prev) =>
        prev ? { ...prev, status: 'FINALIZED' } : null,
      );
      setSaveSuccess('ยืนยันผลการจัดสรรทุนสำเร็จ ข้อมูลถูกล็อกแล้ว');
    } else {
      await reopenAllocation(roundId);
      setSummary((prev) => (prev ? { ...prev, status: 'EDITING' } : null));
      setSaveSuccess('เปิดผลการจัดสรรกลับมาแก้ไขแล้ว');
    }
    setHasUnsavedChanges(false);
    setTimeout(() => setSaveSuccess(null), 3500);
  };

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (debouncedSearch) {
        const query = debouncedSearch.toLowerCase();
        const matchCode = item.studentCode.toLowerCase().includes(query);
        const matchName = `${item.firstName} ${item.lastName}`
          .toLowerCase()
          .includes(query);
        const matchFaculty = item.faculty.toLowerCase().includes(query);
        if (!matchCode && !matchName && !matchFaculty) return false;
      }
      if (statusFilter === 'AWARDED' && !item.isAwarded) return false;
      if (
        statusFilter === 'NOT_AWARDED' &&
        (item.isAwarded || !item.isDecided)
      ) {
        return false;
      }
      if (statusFilter === 'UNDECIDED' && item.isDecided) return false;
      return true;
    });
  }, [items, debouncedSearch, statusFilter]);

  return (
    <div className="flex flex-col gap-6 w-full max-w-7xl mx-auto pb-12">
      {/* Top Navigation Bar (Consistent with evaluation-results/[id]) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border/70 pb-5">
        <Link
          href="/admin/scholarship-allocation"
          className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition hover:-translate-x-0.5"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>กลับไปหน้ารายการรอบทุน</span>
        </Link>

        <StatusBadge
          variant={isFinalized ? 'success' : 'draft'}
          label={isFinalized ? 'จัดสรรสำเร็จ' : 'กำลังจัดสรร'}
        />
      </div>

      <PageHeader title={summary?.roundName || 'จัดสรรทุนการศึกษา'} />

      {error && (
        <Alert variant="destructive" title="เกิดข้อผิดพลาด">
          {error}
        </Alert>
      )}

      {saveSuccess && (
        <Alert variant="success">{saveSuccess}</Alert>
      )}

      {loadingData ? (
        <Card className="p-12 text-center text-muted-foreground">
          <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2 text-primary" />
          <p className="text-sm">กำลังโหลดข้อมูลการจัดสรรทุน...</p>
        </Card>
      ) : (
        <>
          {/* Action Toolbar */}
          <Card className="p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              {isFinalized && (
                <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
                  <Lock className="w-4 h-4" />
                  ผลการจัดสรรถูกล็อกแล้ว
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAmountOptionsModalOpen(true)}
                leftIcon={<Banknote className="w-3.5 h-3.5 text-primary" />}
              >
                ตัวเลือกเงินทุน ({amountOptions.length})
              </Button>

              {!isFinalized && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setBudgetModalOpen(true)}
                  leftIcon={<Edit2 className="w-3.5 h-3.5" />}
                >
                  แก้ไขงบประมาณ / จำนวนทุน
                </Button>
              )}

              {!isFinalized && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={
                    savingChanges ||
                    (!hasUnsavedChanges && !hasUndecidedItems) ||
                    currentRemainingBudget < 0 ||
                    isOverQuota
                  }
                  isLoading={savingChanges}
                  onClick={handleSaveChanges}
                  leftIcon={<Save className="w-3.5 h-3.5 text-muted-foreground" />}
                >
                  บันทึกแบบร่าง
                </Button>
              )}

              {isFinalized ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setFinalizeMode('reopen');
                    setFinalizeModalOpen(true);
                  }}
                  leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                  className="border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800"
                >
                  เปิดผลกลับมาแก้ไข
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  disabled={currentRemainingBudget < 0 || isOverQuota}
                  onClick={() => {
                    setFinalizeMode('finalize');
                    setFinalizeModalOpen(true);
                  }}
                  leftIcon={<Verified className="w-3.5 h-3.5" />}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  ยืนยันจัดสรรสำเร็จ
                </Button>
              )}
            </div>
          </Card>

          <BudgetBarometer
            totalBudget={currentTotalBudget}
            allocatedAmount={currentAllocatedAmount}
            remainingBudget={currentRemainingBudget}
            recipientsCount={currentRecipientsCount}
            maxRecipients={currentMaxRecipients}
          />

          {amountOptions.length === 0 && (
            <Alert
              variant="warning"
              className="flex flex-wrap items-center justify-between gap-2"
            >
              <span>
                รอบทุนนี้ยังไม่ได้กำหนดตัวเลือกจำนวนเงินทุนสำหรับ Dropdown
                กรุณากำหนดตัวเลือกก่อนจัดสรร
              </span>
              <Button
                type="button"
                size="sm"
                onClick={() => setAmountOptionsModalOpen(true)}
                className="bg-amber-600 hover:bg-amber-700 text-white"
              >
                กำหนดตัวเลือกเงินทุน
              </Button>
            </Alert>
          )}

          {/* Filter Toolbar (Consistent with other pages) */}
          <Card className="p-3 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
              <div className="flex-1 w-full max-w-md">
                <Input
                  leftIcon={<Search className="h-4 w-4" />}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="ค้นหาด้วยรหัสนักศึกษา ชื่อ หรือคณะ..."
                />
              </div>

              <div className="w-full sm:w-48">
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
                  <option value="ALL">สถานะ: ทั้งหมด</option>
                  <option value="AWARDED">ได้รับทุน</option>
                  <option value="NOT_AWARDED">ไม่ให้รับทุน</option>
                  <option value="UNDECIDED">ยังไม่เลือก</option>
                </Select>
              </div>
            </div>

            <div className="text-xs text-muted-foreground self-end sm:self-center px-2">
              แสดง {filteredItems.length} รายการ (หน้าละ 20 คน)
            </div>
          </Card>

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
        </>
      )}

      <SetBudgetModal
        isOpen={budgetModalOpen}
        onClose={() => setBudgetModalOpen(false)}
        onConfirm={handleSaveQuota}
        currentBudget={currentTotalBudget}
        currentMaxRecipients={currentMaxRecipients}
        minAllowedBudget={currentAllocatedAmount}
        minAllowedRecipients={currentRecipientsCount}
        isEditing={true}
      />

      <AmountOptionsModal
        isOpen={amountOptionsModalOpen}
        onClose={() => setAmountOptionsModalOpen(false)}
        onSave={handleSaveAmountOptions}
        initialOptions={amountOptions}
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
        onConfirm={handleFinalizeOrReopen}
        mode={finalizeMode}
        totalBudget={currentTotalBudget}
        allocatedAmount={currentAllocatedAmount}
        remainingBudget={currentRemainingBudget}
        recipientsCount={currentRecipientsCount}
      />
    </div>
  );
}
