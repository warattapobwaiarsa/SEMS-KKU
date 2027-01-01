'use client';

import React from 'react';
import {
  Layers,
  PauseCircle,
  Search,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { AnimatedCount, FilterBar, Input } from '@/components/ui';
import type { UsersCounts } from '@/types/users';

export type UserFilterTab = 'ALL' | 'EVALUATOR' | 'ADMIN' | 'INACTIVE';

export interface UsersFilterBarProps {
  search: string;
  onSearchChange: (value: string) => void;
  activeTab: UserFilterTab;
  onTabChange: (tab: UserFilterTab) => void;
  counts: UsersCounts;
  /** True while the list is loading. */
  loading?: boolean;
}

export function UsersFilterBar({
  search,
  onSearchChange,
  activeTab,
  onTabChange,
  counts,
  loading = false,
}: UsersFilterBarProps) {
  const tabs: Array<{
    id: UserFilterTab;
    label: string;
    count: number;
    icon: typeof Layers;
    activeColor: string;
    badgeColor: string;
  }> = [
    {
      id: 'ALL',
      label: 'ทั้งหมด',
      count: counts.totalAll,
      icon: Layers,
      activeColor: 'bg-primary text-primary-foreground shadow-xs',
      badgeColor: 'bg-primary-foreground/20 text-primary-foreground',
    },
    {
      id: 'EVALUATOR',
      label: 'ผู้ประเมิน',
      count: counts.evaluator,
      icon: UserCheck,
      activeColor:
        'bg-blue-600 text-white shadow-xs ring-2 ring-blue-600/30',
      badgeColor:
        'bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-200',
    },
    {
      id: 'ADMIN',
      label: 'ผู้ดูแลระบบ',
      count: counts.admin,
      icon: ShieldCheck,
      activeColor:
        'bg-amber-600 text-white shadow-xs ring-2 ring-amber-600/30',
      badgeColor:
        'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200',
    },
    {
      id: 'INACTIVE',
      label: 'ปิดใช้งาน',
      count: counts.inactive,
      icon: PauseCircle,
      activeColor:
        'bg-slate-700 text-white shadow-xs ring-2 ring-slate-700/30',
      badgeColor:
        'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
    },
  ];

  return (
    <FilterBar
      left={
        <div className="flex items-center gap-1.5 p-1 bg-muted/50 border border-border/80 rounded-2xl overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all shrink-0 whitespace-nowrap cursor-pointer ${
                  isActive
                    ? tab.activeColor
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/70'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
                <AnimatedCount
                  value={tab.count}
                  loading={loading}
                  className={`px-1.5 py-0.5 min-h-5 rounded-md font-mono text-xs font-bold transition-colors ${
                    isActive ? 'bg-white/20 text-white' : tab.badgeColor
                  }`}
                />
              </button>
            );
          })}
        </div>
      }
      search={
        <>
          <Input
            leftIcon={<Search className="h-4 w-4" />}
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="ค้นหาด้วยชื่อ-นามสกุล หรืออีเมล..."
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground rounded-md cursor-pointer"
              aria-label="ล้างคำค้นหา"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </>
      }
    />
  );
}
