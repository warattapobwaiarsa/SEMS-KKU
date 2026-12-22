/**
 * หน้ารายการรอบทุนการศึกษาสำหรับจัดสรรทุน (Scholarship Allocation Rounds Table)
 * Route: /admin/scholarship-allocation
 * แสดงเฉพาะรอบที่ปิดรับการประเมินแล้ว (CLOSED รวมถึงรอบที่เปิดกลับมาแก้ไขแล้วปิดใหม่)
 */
'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Calendar,
  Search,
  Users,
  ArrowRight,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  PageHeader,
  Pagination,
  Button,
  Input,
  Alert,
  EmptyState,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  Card,
} from '@/components/ui';
import { RoundStageIndicator } from '@/components/rounds/round-stage-indicator';
import { fetchRoundsList } from '@/services/rounds.service';
import type { ScholarshipRoundListItem } from '@/types/rounds';
import { useDebounce } from '@/lib/use-debounce';

const ROUNDS_PAGE_SIZE = 20;

export default function ScholarshipAllocationRoundsPage() {
  const [rounds, setRounds] = useState<ScholarshipRoundListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounce(searchTerm, 400);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({
    page: 1,
    limit: ROUNDS_PAGE_SIZE,
    total: 0,
    totalPages: 1,
  });

  const loadRounds = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetchRoundsList({
        page,
        limit: ROUNDS_PAGE_SIZE,
        search: debouncedSearch.trim() || undefined,
        status: 'CLOSED',
      });

      const list = res.data || [];
      setRounds(list);
      if (res.meta) {
        setMeta(res.meta);
      } else {
        setMeta({
          page,
          limit: ROUNDS_PAGE_SIZE,
          total: list.length,
          totalPages: 1,
        });
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการโหลดรอบทุนการศึกษา';
      setError(msg);
      setRounds([]);
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch]);

  useEffect(() => {
    void Promise.resolve().then(() => loadRounds());
  }, [loadRounds]);

  const handleClearSearch = () => {
    setSearchTerm('');
    setPage(1);
  };

  return (
    <div className="flex flex-col gap-6 w-full max-w-7xl mx-auto pb-12">
      <PageHeader title="การจัดสรรทุนการศึกษา" />

      {/* Search Bar Card */}
      <Card className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 shadow-xs">
        <div className="text-xs font-medium text-muted-foreground px-2">
          แสดงเฉพาะรอบทุนที่ปิดรับการประเมินแล้ว (พร้อมสำหรับจัดสรรทุน)
        </div>

        <div className="relative flex-1 max-w-md w-full">
          <Input
            leftIcon={<Search className="h-4 w-4" />}
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPage(1);
            }}
            placeholder="ค้นหาชื่อรอบทุน หรือปีการศึกษา..."
          />
          {searchTerm && (
            <button
              type="button"
              onClick={handleClearSearch}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground rounded-md"
              title="ล้างข้อความค้นหา"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </Card>

      {error && (
        <Alert variant="destructive" title="ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-1">
            <p className="text-xs text-destructive/90">{error}</p>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => void loadRounds()}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              className="shrink-0 self-end sm:self-auto"
            >
              ลองใหม่อีกครั้ง
            </Button>
          </div>
        </Alert>
      )}

      {/* Main Rounds Table (Desktop Table + Mobile Cards) */}
      <Card className="overflow-hidden w-full min-h-[460px] flex flex-col justify-between shadow-xs">
        {/* Mobile View (< md) */}
        <div className="block md:hidden">
          {loading ? (
            <div className="p-16 text-center">
              <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-primary border-r-transparent align-[-0.125em]" />
              <p className="mt-4 text-sm text-muted-foreground animate-pulse">
                กำลังโหลดรายการรอบทุน...
              </p>
            </div>
          ) : rounds.length === 0 ? (
            <div className="p-8 text-center">
              <EmptyState
                icon={Calendar}
                title={
                  searchTerm
                    ? 'ไม่พบรอบทุนตามคำค้นหา'
                    : 'ยังไม่มีรอบทุนที่ปิดการประเมิน'
                }
                description={
                  searchTerm
                    ? 'ไม่พบข้อมูลที่ตรงกับคำค้นหา กรุณาลองคำอื่น หรือกดล้างการค้นหา'
                    : 'รอบทุนจะปรากฏที่นี่เมื่อปิดรับการประเมิน (CLOSED) แล้ว'
                }
              >
                {searchTerm && (
                  <Button variant="secondary" onClick={handleClearSearch}>
                    ล้างการค้นหา
                  </Button>
                )}
              </EmptyState>
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {rounds.map((round) => (
                <div key={round.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-foreground">
                        {round.name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {round.scholarshipTypeName || 'ทุนการศึกษาทั่วไป'}
                      </div>
                    </div>
                    <RoundStageIndicator status={round.status} />
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-mono font-semibold text-foreground">
                      ปี {round.academicYear}/{round.semester}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono font-semibold text-foreground">
                      <Users className="h-3.5 w-3.5 text-blue-600" />
                      {round.applicantCount} คน
                    </span>
                  </div>
                  <Link
                    href={`/admin/scholarship-allocation/${round.id}`}
                    className="block"
                  >
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full justify-center bg-primary/5 text-primary border-primary/20 hover:bg-primary hover:text-white"
                      rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                    >
                      จัดสรรทุนการศึกษา
                    </Button>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Desktop Table View (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <Table className="table-fixed min-w-[860px]">
            <TableHeader>
              <TableRow>
                <TableHead className="w-2/6">ชื่อรอบทุนการศึกษา</TableHead>
                <TableHead className="w-1/6 text-center">ปี/ภาคเรียน</TableHead>
                <TableHead className="w-1/6 text-center">ผู้สมัคร</TableHead>
                <TableHead className="w-1/6 text-center">สถานะ</TableHead>
                <TableHead className="w-1/6 text-center">ดำเนินการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-24 text-center">
                    <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-primary border-r-transparent align-[-0.125em]" />
                    <p className="mt-4 text-sm text-muted-foreground animate-pulse">
                      กำลังโหลดรายการรอบทุน...
                    </p>
                  </TableCell>
                </TableRow>
              ) : rounds.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-20 px-4 text-center">
                    <div className="max-w-md mx-auto">
                      <EmptyState
                        icon={Calendar}
                        title={
                          searchTerm
                            ? 'ไม่พบรอบทุนตามคำค้นหา'
                            : 'ยังไม่มีรอบทุนที่ปิดการประเมิน'
                        }
                        description={
                          searchTerm
                            ? 'ไม่พบข้อมูลที่ตรงกับคำค้นหา กรุณาลองคำอื่น หรือกดล้างการค้นหา'
                            : 'รอบทุนจะปรากฏที่นี่เมื่อปิดรับการประเมิน (CLOSED) แล้ว'
                        }
                      >
                        {searchTerm && (
                          <Button variant="secondary" onClick={handleClearSearch}>
                            ล้างการค้นหา
                          </Button>
                        )}
                      </EmptyState>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                rounds.map((round) => (
                  <TableRow key={round.id} className="group">
                    <TableCell className="font-medium">
                      <div className="flex flex-col gap-1">
                        <span className="font-bold text-foreground group-hover:text-primary transition-colors text-sm">
                          {round.name}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {round.scholarshipTypeName || 'ทุนการศึกษาทั่วไป'}
                        </span>
                      </div>
                    </TableCell>

                    <TableCell className="text-center">
                      <span className="inline-flex items-center font-mono font-bold px-2.5 py-1 rounded-lg bg-muted text-xs text-foreground border border-border/60">
                        {round.academicYear}/{round.semester}
                      </span>
                    </TableCell>

                    <TableCell className="text-center">
                      <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-foreground px-2.5 py-1 rounded-lg bg-muted/60 border border-border/40">
                        <Users className="h-3.5 w-3.5 text-blue-600" />
                        {round.applicantCount} คน
                      </span>
                    </TableCell>

                    <TableCell className="text-center">
                      <div className="flex justify-center">
                        <RoundStageIndicator status={round.status} />
                      </div>
                    </TableCell>

                    <TableCell className="text-center">
                      <Link href={`/admin/scholarship-allocation/${round.id}`}>
                        <Button
                          variant="outline"
                          size="sm"
                          className="min-w-[140px] justify-center whitespace-nowrap bg-primary/5 text-primary border-primary/20 hover:bg-primary hover:text-white hover:border-transparent font-medium shrink-0 text-xs px-2.5"
                          rightIcon={<ArrowRight className="h-3 w-3 shrink-0" />}
                        >
                          จัดสรรทุนการศึกษา
                        </Button>
                      </Link>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <Pagination
          currentPage={meta.page}
          totalPages={meta.totalPages}
          total={meta.total}
          limit={ROUNDS_PAGE_SIZE}
          onPageChange={(p) => setPage(p)}
        />
      </Card>
    </div>
  );
}
