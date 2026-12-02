'use client';

import React, { useMemo } from 'react';
import { Eye, Users } from 'lucide-react';
import { CustomSelect } from '@/components/ui/select';
import {
  Button,
  Card,
  Pagination,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui';
import type {
  AllocationAmountOption,
  AllocationApplicantItem,
} from '@/types/allocation';

export const ALLOCATION_PAGE_SIZE = 20;

interface AllocationTableProps {
  items: AllocationApplicantItem[];
  amountOptions: AllocationAmountOption[];
  selectedIds: number[];
  isFinalized: boolean;
  page: number;
  onPageChange: (page: number) => void;
  onToggleSelect: (applicantId: number) => void;
  onToggleSelectPage: (pageApplicantIds: number[], selectAll: boolean) => void;
  onClearSelection: () => void;
  /** val === 0 หมายถึงเลือก "ไม่ให้รับทุน", val > 0 หมายถึงได้รับทุนตามจำนวนนั้น */
  onAmountChange: (applicantId: number, selectedAmount: number) => void;
  onViewApplicant: (applicant: AllocationApplicantItem) => void;
}

export function AllocationTable({
  items,
  amountOptions,
  selectedIds,
  isFinalized,
  page,
  onPageChange,
  onToggleSelect,
  onToggleSelectPage,
  onClearSelection,
  onAmountChange,
  onViewApplicant,
}: AllocationTableProps) {
  const totalPages = Math.max(1, Math.ceil(items.length / ALLOCATION_PAGE_SIZE));
  const safePage = Math.min(Math.max(1, page), totalPages);

  const pagedItems = useMemo(() => {
    const start = (safePage - 1) * ALLOCATION_PAGE_SIZE;
    return items.slice(start, start + ALLOCATION_PAGE_SIZE);
  }, [items, safePage]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const pageIds = useMemo(
    () => pagedItems.map((item) => item.applicantId),
    [pagedItems],
  );
  const isAllPageSelected =
    pageIds.length > 0 && pageIds.every((id) => selectedSet.has(id));

  return (
    <div className="space-y-3">
      {selectedIds.length > 0 && !isFinalized && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-primary/10 border border-primary/20 text-xs">
          <div className="flex items-center gap-2 font-semibold text-primary">
            <Users className="w-4 h-4 shrink-0" />
            <span>
              เลือกอยู่ {selectedIds.length} คน — การเปลี่ยน Dropdown ในแถวที่เลือกจะมีผลกับทั้ง{' '}
              {selectedIds.length} คนพร้อมกัน
            </span>
          </div>
          <button
            type="button"
            onClick={onClearSelection}
            className="font-semibold text-primary underline hover:opacity-80 cursor-pointer"
          >
            ล้างการเลือก
          </button>
        </div>
      )}

      <Card className="overflow-hidden w-full flex flex-col justify-between shadow-xs">
        <div className="overflow-x-auto">
          <Table className="min-w-[880px]">
            <TableHeader>
              <TableRow>
                <TableHead className="text-center w-10">
                  <input
                    type="checkbox"
                    aria-label="เลือกทั้งหมดในหน้านี้"
                    disabled={isFinalized || pagedItems.length === 0}
                    checked={isAllPageSelected}
                    onChange={(e) => onToggleSelectPage(pageIds, e.target.checked)}
                    className="w-4 h-4 accent-primary rounded cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  />
                </TableHead>
                <TableHead className="text-center w-16">อันดับ</TableHead>
                <TableHead className="w-32">รหัสนักศึกษา</TableHead>
                <TableHead>ชื่อ-นามสกุล</TableHead>
                <TableHead>คณะ / สาขาวิชา</TableHead>
                <TableHead className="text-right w-24">คะแนนรวม</TableHead>
                <TableHead className="text-center w-52">จำนวนเงินทุน (บาท)</TableHead>
                <TableHead className="text-center w-32">จัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagedItems.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className="py-12 text-center text-muted-foreground italic"
                  >
                    ไม่พบข้อมูลผู้สมัครที่ตรงกับเงื่อนไข
                  </TableCell>
                </TableRow>
              ) : (
                pagedItems.map((item) => {
                  const isChecked = selectedSet.has(item.applicantId);
                  const isDecided = item.isDecided === true;
                  const selectValue: number | '' = !isDecided
                    ? ''
                    : item.isAwarded
                      ? item.amount
                      : 0;

                  const dropdownOptions = [
                    { value: 0 as number | '', label: 'ไม่ให้รับทุน' },
                    ...amountOptions.map((opt) => ({
                      value: opt.amount as number | '',
                      label: `${opt.amount.toLocaleString()} บาท`,
                    })),
                    ...(item.isAwarded &&
                    item.amount > 0 &&
                    !amountOptions.some((opt) => opt.amount === item.amount)
                      ? [
                          {
                            value: item.amount as number | '',
                            label: `${item.amount.toLocaleString()} บาท (ค่าเดิม)`,
                          },
                        ]
                      : []),
                  ];

                  return (
                    <TableRow
                      key={item.applicantId}
                      className={
                        isChecked
                          ? 'bg-primary/10 hover:bg-primary/15'
                          : item.isAwarded
                            ? 'bg-emerald-500/5 hover:bg-emerald-500/10'
                            : undefined
                      }
                    >
                      <TableCell className="text-center">
                        <input
                          type="checkbox"
                          aria-label={`เลือก ${item.firstName} ${item.lastName}`}
                          disabled={isFinalized}
                          checked={isChecked}
                          onChange={() => onToggleSelect(item.applicantId)}
                          className="w-4 h-4 accent-primary rounded cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        />
                      </TableCell>
                      <TableCell className="text-center">
                        <span
                          className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold font-mono ${
                            item.rank <= 3
                              ? 'bg-amber-500/20 text-amber-700 dark:text-amber-400'
                              : 'bg-muted text-muted-foreground'
                          }`}
                        >
                          {item.rank}
                        </span>
                      </TableCell>
                      <TableCell className="font-mono font-semibold text-foreground">
                        {item.studentCode}
                      </TableCell>
                      <TableCell className="font-semibold text-foreground">
                        {item.titlePrefix}
                        {item.firstName} {item.lastName}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[220px]">
                        <div className="truncate font-medium text-foreground/80">
                          {item.faculty}
                        </div>
                        <div className="truncate text-muted-foreground/70">
                          {item.major}
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-primary">
                        {item.finalScore.toFixed(2)}
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="w-48 mx-auto text-left">
                          <CustomSelect<number | ''>
                            value={selectValue}
                            disabled={isFinalized}
                            align="right"
                            placeholder="กรุณาเลือกจำนวนเงิน"
                            onChange={(next) => {
                              if (next === '') return;
                              onAmountChange(item.applicantId, Number(next));
                            }}
                            options={dropdownOptions}
                          />
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="min-w-[100px] justify-center whitespace-nowrap bg-primary/5 text-primary border-primary/20 hover:bg-primary hover:text-white hover:border-transparent font-medium shrink-0 text-xs px-2.5"
                          onClick={() => onViewApplicant(item)}
                          leftIcon={<Eye className="w-3.5 h-3.5" />}
                          title="ดูรายละเอียดข้อมูลรายคนและเลขบัตรประชาชน"
                        >
                          ดูข้อมูล
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>

        <Pagination
          currentPage={safePage}
          totalPages={totalPages}
          total={items.length}
          limit={ALLOCATION_PAGE_SIZE}
          onPageChange={onPageChange}
        />
      </Card>
    </div>
  );
}
