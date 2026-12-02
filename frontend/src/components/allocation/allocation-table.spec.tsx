import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AllocationTable } from './allocation-table';
import type { AllocationApplicantItem } from '@/types/allocation';

function makeItem(idx: number, overrides: Partial<AllocationApplicantItem> = {}): AllocationApplicantItem {
  return {
    id: idx,
    applicantId: idx,
    studentCode: `663040${String(idx).padStart(3, '0')}`,
    titlePrefix: 'นาย',
    firstName: `ผู้สมัคร${idx}`,
    lastName: 'ทดสอบ',
    faculty: 'วิศวกรรมศาสตร์',
    major: 'คอมพิวเตอร์',
    studyYear: 2,
    gpa: 3.5,
    finalScore: 90 - idx * 0.5,
    rank: idx,
    isAwarded: false,
    isDecided: false,
    amount: 0,
    maskedCitizenId: '1-xxxx-xxxxx-xx-x',
    phone: '081-000-0000',
    email: `u${idx}@kkumail.com`,
    ...overrides,
  };
}

describe('AllocationTable', () => {
  const amountOptions = [{ amount: 5000 }, { amount: 10000 }];

  it('renders placeholder "กรุณาเลือกจำนวนเงิน" for undecided items and no toggle switch', () => {
    render(
      <AllocationTable
        items={[makeItem(1)]}
        amountOptions={amountOptions}
        selectedIds={[]}
        isFinalized={false}
        page={1}
        onPageChange={vi.fn()}
        onToggleSelect={vi.fn()}
        onToggleSelectPage={vi.fn()}
        onClearSelection={vi.fn()}
        onAmountChange={vi.fn()}
        onViewApplicant={vi.fn()}
      />,
    );

    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(screen.queryByText('GPAX')).not.toBeInTheDocument();
    expect(screen.getByText('กรุณาเลือกจำนวนเงิน')).toBeInTheDocument();
  });

  it('shows "ไม่ให้รับทุน" when item is decided with isAwarded=false', () => {
    render(
      <AllocationTable
        items={[makeItem(1, { isDecided: true, isAwarded: false, amount: 0 })]}
        amountOptions={amountOptions}
        selectedIds={[]}
        isFinalized={false}
        page={1}
        onPageChange={vi.fn()}
        onToggleSelect={vi.fn()}
        onToggleSelectPage={vi.fn()}
        onClearSelection={vi.fn()}
        onAmountChange={vi.fn()}
        onViewApplicant={vi.fn()}
      />,
    );

    expect(screen.getByText('ไม่ให้รับทุน')).toBeInTheDocument();
  });

  it('shows multi-select banner and paginates at 20 items per page', () => {
    const items = Array.from({ length: 25 }, (_, i) => makeItem(i + 1));
    const onToggleSelectPage = vi.fn();
    const onClearSelection = vi.fn();

    render(
      <AllocationTable
        items={items}
        amountOptions={amountOptions}
        selectedIds={[1, 2, 3]}
        isFinalized={false}
        page={1}
        onPageChange={vi.fn()}
        onToggleSelect={vi.fn()}
        onToggleSelectPage={onToggleSelectPage}
        onClearSelection={onClearSelection}
        onAmountChange={vi.fn()}
        onViewApplicant={vi.fn()}
      />,
    );

    expect(screen.getByText(/เลือกอยู่ 3 คน/)).toBeInTheDocument();
    expect(screen.getByText(/ผู้สมัคร20 ทดสอบ/)).toBeInTheDocument();
    expect(screen.queryByText(/ผู้สมัคร21 ทดสอบ/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'ล้างการเลือก' }));
    expect(onClearSelection).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByLabelText('เลือกทั้งหมดในหน้านี้'));
    expect(onToggleSelectPage).toHaveBeenCalledWith(
      Array.from({ length: 20 }, (_, i) => i + 1),
      true,
    );
  });
});
