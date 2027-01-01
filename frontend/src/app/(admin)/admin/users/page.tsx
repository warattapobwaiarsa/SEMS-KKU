'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FileSpreadsheet, UserPlus } from 'lucide-react';
import { ADMIN_PAGE_CONTAINER_CLASS, Alert, Button, PageHeader } from '@/components/ui';
import {
  UsersFilterBar,
  type UserFilterTab,
} from '@/components/users/users-filter-bar';
import { UsersTable } from '@/components/users/users-table';
import { ImportUsersModal } from '@/components/users/import-users-modal';
import { CreateUserModal } from '@/components/users/create-user-modal';
import { useDebounce } from '@/lib/use-debounce';
import { ApiError } from '@/lib/api-client';
import { useAuth } from '@/components/auth/auth-provider';
import { fetchUsers, updateUser } from '@/services/users.service';
import type { UserItem, UsersCounts } from '@/types/users';

const DEFAULT_COUNTS: UsersCounts = {
  totalAll: 0,
  active: 0,
  inactive: 0,
  evaluator: 0,
  admin: 0,
};

export default function UsersPage() {
  const { user: authUser } = useAuth();
  const currentUserId = authUser?.id;

  const [users, setUsers] = useState<UserItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [counts, setCounts] = useState<UsersCounts>(DEFAULT_COUNTS);
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<UserFilterTab>('ALL');
  const [loading, setLoading] = useState(true);
  const [togglingUserId, setTogglingUserId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  const debouncedSearch = useDebounce(search, 350);
  // Latest request id: drop responses that are older than the newest request.
  const requestIdRef = useRef(0);

  const loadUsers = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchUsers({
        page,
        limit: 20,
        search: debouncedSearch.trim() || undefined,
        role:
          activeTab === 'EVALUATOR' || activeTab === 'ADMIN'
            ? activeTab
            : undefined,
        isActive: activeTab === 'INACTIVE' ? false : undefined,
      });
      if (requestId !== requestIdRef.current) return;
      setUsers(res.data);
      setTotalPages(res.meta.totalPages);
      if (res.meta.counts) {
        setCounts(res.meta.counts);
      }
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      setError(
        err instanceof ApiError
          ? err.message
          : 'ไม่สามารถโหลดข้อมูลผู้ใช้งานได้',
      );
      setUsers([]);
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [page, debouncedSearch, activeTab]);

  useEffect(() => {
    void Promise.resolve().then(() => loadUsers());
  }, [loadUsers]);

  const handleSearchChange = (value: string) => {
    setSearch(value);
    if (page !== 1) setPage(1);
  };

  const handleTabChange = (tab: UserFilterTab) => {
    setActiveTab(tab);
    if (page !== 1) setPage(1);
  };

  const handleToggleActive = async (user: UserItem) => {
    setError(null);
    setFeedback(null);
    setTogglingUserId(user.id);
    try {
      const updated = await updateUser(user.id, { isActive: !user.isActive });
      setFeedback(
        `${updated.isActive ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}บัญชี ${updated.name} เรียบร้อยแล้ว`,
      );
      await loadUsers();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'ไม่สามารถอัปเดตสถานะผู้ใช้งานได้',
      );
    } finally {
      setTogglingUserId(null);
    }
  };

  return (
    <div className={ADMIN_PAGE_CONTAINER_CLASS}>
      <PageHeader
        title="ผู้ใช้งาน"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              leftIcon={<FileSpreadsheet className="w-4 h-4" />}
              onClick={() => setIsImportModalOpen(true)}
            >
              นำเข้าจาก Excel
            </Button>
            <Button
              variant="primary"
              leftIcon={<UserPlus className="w-4 h-4" />}
              onClick={() => setIsCreateModalOpen(true)}
            >
              เพิ่มผู้ใช้งาน
            </Button>
          </div>
        }
      />

      {error && <Alert variant="destructive">{error}</Alert>}
      {feedback && <Alert variant="success">{feedback}</Alert>}

      <UsersFilterBar
        search={search}
        onSearchChange={handleSearchChange}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        counts={counts}
        loading={loading}
      />

      <UsersTable
        users={users}
        loading={loading}
        page={page}
        totalPages={totalPages}
        currentUserId={currentUserId}
        togglingUserId={togglingUserId}
        onPageChange={setPage}
        onToggleActive={handleToggleActive}
        onOpenImport={() => setIsImportModalOpen(true)}
      />

      <ImportUsersModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onSuccess={(count) => {
          setFeedback(`นำเข้าบัญชีผู้ใช้งานจาก Excel สำเร็จ ${count} รายการ`);
          setPage(1);
          void loadUsers();
        }}
      />

      <CreateUserModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSuccess={() => {
          setFeedback('เพิ่มผู้ใช้งานใหม่เรียบร้อยแล้ว');
          setPage(1);
          void loadUsers();
        }}
      />
    </div>
  );
}
