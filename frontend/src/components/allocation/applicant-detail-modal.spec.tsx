import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ApplicantDetailModal } from './applicant-detail-modal';
import type { AllocationApplicantItem } from '@/types/allocation';
import { revealApplicantCitizenId } from '@/services/allocation.service';

vi.mock('@/services/allocation.service', () => ({
  revealApplicantCitizenId: vi.fn(),
}));

const revealMock = vi.mocked(revealApplicantCitizenId);

function buildApplicant(
  overrides: Partial<AllocationApplicantItem> = {},
): AllocationApplicantItem {
  return {
    id: 1,
    applicantId: 1,
    studentCode: 'ST-001',
    titlePrefix: 'นาย',
    firstName: 'สมชาย',
    lastName: 'ใจดี',
    faculty: 'วิศวกรรมศาสตร์',
    major: 'คอมพิวเตอร์',
    studyYear: 4,
    gpa: 3.5,
    finalScore: 85,
    rank: 1,
    isAwarded: true,
    amount: 50000,
    maskedCitizenId: '1-2345-XXXXX-XX-1',
    phone: '0810000001',
    email: 'a@kku.ac.th',
    ...overrides,
  };
}

function renderModal(applicant: AllocationApplicantItem) {
  return render(
    <ApplicantDetailModal applicant={applicant} isOpen onClose={() => {}} />,
  );
}

describe('ApplicantDetailModal — PDPA state reset', () => {
  beforeEach(() => {
    revealMock.mockReset();
  });

  it('ไม่แสดงเลขบัตรของผู้สมัครคนก่อนหน้าหลังเปลี่ยนผู้สมัคร', async () => {
    revealMock.mockResolvedValueOnce({
      citizenId: '1-1111-11111-11-1',
    } as never);

    const { rerender } = renderModal(buildApplicant({ applicantId: 1 }));

    fireEvent.click(screen.getByText('เปิดดูเลขเต็ม'));
    fireEvent.click(screen.getByText('ยืนยันเปิดดูเลขเต็ม'));

    await waitFor(() => {
      expect(screen.getByText('1-1111-11111-11-1')).toBeInTheDocument();
    });

    // เปลี่ยนไปผู้สมัครคนที่ 2 โดยไม่ปิด modal
    rerender(
      <ApplicantDetailModal
        applicant={buildApplicant({
          applicantId: 2,
          maskedCitizenId: '1-9999-XXXXX-XX-9',
        })}
        isOpen
        onClose={() => {}}
      />,
    );

    await waitFor(() => {
      expect(
        screen.queryByText('1-1111-11111-11-1'),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByText('1-9999-XXXXX-XX-9')).toBeInTheDocument();
    // ต้องกลับไปสถานะเริ่มต้น (ปุ่มเปิดดูเลขเต็ม) ไม่ค้างสถานะยืนยันของคนก่อน
    expect(screen.getByText('เปิดดูเลขเต็ม')).toBeInTheDocument();
  });

  it('แสดงข้อความแจ้งเตือนเมื่อดึงเลขบัตรไม่สำเร็จ (ไม่คืนเลขปลอม)', async () => {
    revealMock.mockRejectedValueOnce(new Error('network error'));

    renderModal(buildApplicant());

    fireEvent.click(screen.getByText('เปิดดูเลขเต็ม'));
    fireEvent.click(screen.getByText('ยืนยันเปิดดูเลขเต็ม'));

    await waitFor(() => {
      expect(
        screen.getByText('ไม่สามารถดึงเลขประจำตัวประชาชนได้ กรุณาลองใหม่อีกครั้ง'),
      ).toBeInTheDocument();
    });
    // ต้องไม่แสดงเลขบัตรใด ๆ ที่ไม่ได้มาจาก API
    expect(screen.queryByText('1100200345678')).not.toBeInTheDocument();
  });
});
