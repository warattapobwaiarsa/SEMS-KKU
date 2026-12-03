'use client';

import React from 'react';
import { Power, ShieldCheck, UserCheck, Users } from 'lucide-react';
import {
  Button,
  EmptyState,
  Pagination,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui';
import type { UserItem } from '@/types/users';

export interface UsersTableProps {
  users: UserItem[];
  loading: boolean;
  page: number;
  totalPages: number;
  currentUserId?: number;
  togglingUserId: number | null;
  onPageChange: (page: number) => void;
  onToggleActive: (user: UserItem) => void;
  onOpenImport: () => void;
}

export function UsersTable({
  users,
  loading,
  page,
  totalPages,
  currentUserId,
  togglingUserId,
  onPageChange,
  onToggleActive,
  onOpenImport,
}: UsersTableProps) {
  return (
    <div className="space-y-4">
      <div className="bg-card border border-border/80 rounded-2xl shadow-xs overflow-hidden">
        <Table className="table-fixed min-w-[760px]">
          <TableHeader>
            <TableRow>
              <TableHead className="w-2/5">ผู้ใช้งาน</TableHead>
              <TableHead className="w-1/5 text-center">บทบาท</TableHead>
              <TableHead className="w-1/5 text-center">สถานะ</TableHead>
              <TableHead className="w-1/5 text-center">จัดการ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={4} className="py-24 text-center">
                  <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-primary border-r-transparent align-[-0.125em]" />
                  <p className="mt-4 text-sm text-muted-foreground animate-pulse">
                    กำลังโหลดรายชื่อผู้ใช้งาน...
                  </p>
                </TableCell>
              </TableRow>
            ) : users.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="py-20 px-4 text-center">
                  <div className="max-w-md mx-auto">
                    <EmptyState
                      icon={Users}
                      title="ไม่พบข้อมูลผู้ใช้งาน"
                      description="ลองเปลี่ยนคำค้นหาหรือแท็บตัวกรอง หรือนำเข้าบัญชีผู้ประเมินจากไฟล์ Excel"
                      actionLabel="นำเข้าจาก Excel"
                      onAction={onOpenImport}
                    />
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              users.map((user) => {
                const isSelf =
                  currentUserId !== undefined && user.id === currentUserId;
                return (
                  <TableRow
                    key={user.id}
                    className="hover:bg-muted/30 transition-colors"
                  >
                    <TableCell>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-foreground truncate">
                            {user.name}
                          </span>
                          {isSelf && (
                            <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-primary/10 text-primary border border-primary/20 shrink-0">
                              บัญชีของคุณ
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5 truncate">
                          {user.email}
                        </div>
                      </div>
                    </TableCell>

                  <TableCell className="text-center">
                    {user.role === 'ADMIN' ? (
                      <span className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50">
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>ผู้ดูแลระบบ</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/50">
                        <UserCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>ผู้ประเมิน</span>
                      </span>
                    )}
                  </TableCell>

                  <TableCell className="text-center">
                    {user.isActive ? (
                      <span className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                        <span>เปิดใช้งาน</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/50">
                        <span className="h-1.5 w-1.5 rounded-full bg-rose-500 shrink-0" />
                        <span>ปิดใช้งาน</span>
                      </span>
                    )}
                  </TableCell>

                  <TableCell className="text-center">
                    <div className="flex items-center justify-center">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={
                          togglingUserId === user.id ||
                          (isSelf && user.isActive)
                        }
                        title={
                          isSelf && user.isActive
                            ? 'ไม่สามารถปิดใช้งานบัญชีของตนเองได้'
                            : undefined
                        }
                        onClick={() => onToggleActive(user)}
                        className={
                          isSelf && user.isActive
                            ? 'min-w-[104px] justify-center whitespace-nowrap bg-muted/40 text-muted-foreground border-border/60 font-medium text-xs px-2.5 rounded-xl cursor-not-allowed opacity-60'
                            : user.isActive
                              ? 'min-w-[104px] justify-center whitespace-nowrap bg-rose-50/70 text-rose-700 border-rose-200/80 hover:bg-rose-600 hover:text-white hover:border-transparent font-medium text-xs px-2.5 rounded-xl dark:bg-rose-950/30 dark:text-rose-300 dark:border-rose-900/50'
                              : 'min-w-[104px] justify-center whitespace-nowrap bg-emerald-50/70 text-emerald-700 border-emerald-200/80 hover:bg-emerald-600 hover:text-white hover:border-transparent font-medium text-xs px-2.5 rounded-xl dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-900/50'
                        }
                        leftIcon={<Power className="w-3.5 h-3.5 shrink-0" />}
                      >
                        {user.isActive ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
        <Pagination
          currentPage={page}
          totalPages={totalPages}
          onPageChange={onPageChange}
        />
      )}
    </div>
  );
}
