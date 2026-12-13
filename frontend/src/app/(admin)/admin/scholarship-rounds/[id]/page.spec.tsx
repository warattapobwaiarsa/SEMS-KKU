import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import RoundDetailPage from './page';
import * as roundsService from '@/services/rounds.service';
import * as criteriaService from '@/services/criteria.service';
import type { ScholarshipRoundDetail } from '@/types/rounds';

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: '1' }),
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/services/rounds.service', () => ({
  fetchRoundById: vi.fn(),
  updateRoundCriteriaOptions: vi.fn(),
  checkOpenReadiness: vi.fn(),
  openRound: vi.fn(),
  checkCloseStatus: vi.fn(),
  closeRound: vi.fn(),
  updateRound: vi.fn(),
  linkRoundCriteria: vi.fn(),
  reopenRound: vi.fn(),
}));

vi.mock('@/services/criteria.service', () => ({
  fetchAllCriteria: vi.fn(),
}));

vi.mock('@/services/users.service', () => ({
  fetchUsers: vi.fn().mockResolvedValue({
    success: true,
    statusCode: 200,
    data: [],
    meta: { total: 0, page: 1, limit: 200, totalPages: 1 },
  }),
}));

const buildRound = (
  status: ScholarshipRoundDetail['status'],
): ScholarshipRoundDetail => ({
  id: 1,
  name: 'รอบทดสอบ',
  academicYear: 2569,
  semester: 1,
  scholarshipTypeId: 1,
  scholarshipTypeName: 'ทุนทดสอบ',
  scholarshipType: { id: 1, name: 'ทุนทดสอบ' },
  status,
  criteriaId: 5,
  criteriaName: 'เกณฑ์กลาง',
  criteriaWillClone: true,
  criteria: {
    id: 5,
    name: 'เกณฑ์กลาง',
    targetScore: 100,
    subCriteria: [
      {
        id: 10,
        title: 'ผลการเรียน',
        type: 'SCORED',
        maxScore: 10,
        allowComment: true,
        options: [{ id: 1, label: 'เดิม', score: 5, sortOrder: 1 }],
      },
      {
        id: 11,
        title: 'หมายเหตุ',
        type: 'TEXT',
        maxScore: null,
        allowComment: false,
      },
    ],
  },
  applicantCount: 1,
  lastInvalidRowsCount: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  openedAt: null,
  closedAt: null,
  updatedAt: '2026-01-01T00:00:00.000Z',
});

describe('RoundDetailPage — score options editor (Feature 1)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(roundsService.fetchRoundById).mockResolvedValue({
      success: true,
      statusCode: 200,
      data: buildRound('DRAFT'),
    });
    vi.mocked(criteriaService.fetchAllCriteria).mockResolvedValue([]);
  });

  it('shows the options editor with the linked criteria options in DRAFT', async () => {
    render(<RoundDetailPage />);

    expect(
      await screen.findByText('Guide คะแนนสำหรับ Dropdown'),
    ).toBeInTheDocument();
    // read mapping: existing option from GET /scholarship-rounds/:id
    expect(screen.getByLabelText('ชื่อตัวเลือกที่ 1')).toHaveValue('เดิม');
    expect(screen.getByLabelText('คะแนนตัวเลือกที่ 1')).toHaveValue(5);
  });

  it('hides the options editor when the round is not DRAFT', async () => {
    vi.mocked(roundsService.fetchRoundById).mockResolvedValue({
      success: true,
      statusCode: 200,
      data: buildRound('OPEN'),
    });

    render(<RoundDetailPage />);

    await screen.findByText('ผลการเรียน');
    expect(
      screen.queryByText('Guide คะแนนสำหรับ Dropdown'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'บันทึกตัวเลือกคะแนน' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'บันทึกผู้ประเมิน' }),
    ).not.toBeInTheDocument();
  });

  it('sends edited options in the save payload', async () => {
    vi.mocked(roundsService.updateRoundCriteriaOptions).mockResolvedValue({
      success: true,
      statusCode: 200,
      data: buildRound('DRAFT'),
    });

    render(<RoundDetailPage />);

    const labelInput = await screen.findByLabelText('ชื่อตัวเลือกที่ 1');
    fireEvent.change(labelInput, { target: { value: 'แก้ไขแล้ว' } });

    // clone notice appears before saving when the criteria is shared/default
    expect(
      screen.getByText(
        'การแก้ไขนี้จะสร้างเกณฑ์เฉพาะรอบนี้ ไม่กระทบรอบอื่น',
      ),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'บันทึกตัวเลือกคะแนน' }),
    );

    await waitFor(() => {
      expect(roundsService.updateRoundCriteriaOptions).toHaveBeenCalledWith(1, {
        subCriteria: [
          { id: 10, options: [{ label: 'แก้ไขแล้ว', score: 5 }] },
        ],
      });
    });
  });

  it('shows the reopen action for a CLOSED round and opens the reason modal', async () => {
    vi.mocked(roundsService.fetchRoundById).mockResolvedValue({
      success: true,
      statusCode: 200,
      data: buildRound('CLOSED'),
    });

    render(<RoundDetailPage />);

    // รอบที่ปิดแล้วยังแก้รายชื่อผู้ประเมินได้ เพื่อเตรียมก่อน reopen
    expect(
      await screen.findByRole('button', { name: 'บันทึกผู้ประเมิน' }),
    ).toBeInTheDocument();

    fireEvent.click(await screen.findByText('เปิดรอบอีกครั้ง'));

    expect(
      await screen.findByText('ยืนยันการเปิดรอบอีกครั้ง'),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(/เหตุผลในการเปิดรอบอีกครั้ง/),
    ).toBeInTheDocument();
  });

  it('บล็อกการเปิดรอบเมื่อรายชื่อผู้ประเมินถูกแก้แต่ยังไม่บันทึก', async () => {
    vi.mocked(roundsService.fetchRoundById).mockResolvedValue({
      success: true,
      statusCode: 200,
      data: {
        ...buildRound('DRAFT'),
        evaluators: [
          {
            id: 2,
            name: 'ผู้ประเมิน ก',
            email: 'evaluator.a@kku.ac.th',
            isActive: true,
          },
        ],
      },
    });

    render(<RoundDetailPage />);

    const removeButton = await screen.findByRole(
      'button',
      { name: 'นำ ผู้ประเมิน ก ออก' },
      { timeout: 5000 },
    );
    fireEvent.click(removeButton);

    fireEvent.click(screen.getByRole('button', { name: /เปิดรอบทุน/ }));

    expect(
      await screen.findByText(
        /กรุณาบันทึกรายชื่อผู้ประเมินประจำรอบทุนก่อนเปิดรอบ/,
      ),
    ).toBeInTheDocument();
    expect(roundsService.checkOpenReadiness).not.toHaveBeenCalled();
  });
});
