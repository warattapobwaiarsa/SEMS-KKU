import React, { Suspense } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  act,
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react';
import EvaluatorScoringPage from './page';
import * as evaluationService from '@/services/evaluation.service';
import { ApiError } from '@/lib/api-client';
import type {
  EvaluatorApplicantDetail,
  MyEvaluationView,
} from '@/types/evaluation';

// Step 10.4 — frontend coverage for editing a SUBMITTED evaluation while OPEN.
// ⚠️ Spec deviation: FR-EVL-12 / BR-EVL-09 / BR-EVL-14 (Evaluator part).

const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
}));

vi.mock('@/services/evaluation.service', () => ({
  fetchApplicantDetail: vi.fn(),
  fetchMyEvaluation: vi.fn(),
  saveMyEvaluation: vi.fn(),
  submitMyEvaluation: vi.fn(),
  updateMyEvaluation: vi.fn(),
}));

// ให้ debounce ยิงทันทีเพื่อทดสอบว่า edit mode กัน auto-save จริง
vi.mock('@/lib/use-debounce', () => ({
  useDebounce: <T,>(value: T) => value,
}));

// ลด side effect ของ panel ซ้าย (Google Maps / OSRM)
vi.mock('@/components/evaluator/applicant-profile-panel', () => ({
  ApplicantProfilePanel: () => <div data-testid="applicant-profile" />,
}));

const applicantDetail: EvaluatorApplicantDetail = {
  id: 2,
  roundId: 1,
  importBatchId: 1,
  legacySeq: null,
  studentCode: '6600000001',
  titlePrefix: 'นาย',
  firstName: 'สมชาย',
  lastName: 'ทดสอบ',
  faculty: 'วิทยาศาสตร์',
  major: 'คอมพิวเตอร์',
  studyYear: 3,
  gpa: 3.5,
  createdAt: '2026-01-01T00:00:00.000Z',
  supportingInfo: null,
  pastScholarships: [],
};

function buildEvaluation(
  overrides: Partial<MyEvaluationView> = {},
): MyEvaluationView {
  return {
    evaluationId: 10,
    applicantId: 2,
    status: 'SUBMITTED',
    isLocked: false,
    canEdit: true,
    totalScore: 5,
    submittedAt: '2026-11-30T10:00:00.000Z',
    updatedAt: '2026-11-30T10:00:00.000Z',
    items: [
      {
        subCriteriaId: 1,
        score: 5,
        comment: null,
        textValue: null,
        optionId: 1,
        subCriteria: {
          id: 1,
          title: 'ผลการเรียน',
          type: 'SCORED',
          maxScore: 10,
          allowComment: true,
          sortOrder: 1,
          options: [
            { id: 1, label: 'ดีมาก', score: 5, sortOrder: 1 },
            { id: 2, label: 'ดี', score: 8, sortOrder: 2 },
            { id: 3, label: 'พอใช้', score: 9, sortOrder: 3 },
          ],
        },
      },
      {
        subCriteriaId: 2,
        score: null,
        comment: null,
        textValue: 'สรุปแล้ว',
        optionId: null,
        subCriteria: {
          id: 2,
          title: 'สรุป',
          type: 'TEXT',
          maxScore: null,
          allowComment: false,
          sortOrder: 2,
          options: [],
        },
      },
    ],
    ...overrides,
  };
}

async function renderPage() {
  await act(async () => {
    render(
      <Suspense fallback={<div>loading</div>}>
        <EvaluatorScoringPage
          params={Promise.resolve({ id: '1', applicantId: '2' })}
        />
      </Suspense>,
    );
    // ให้ promise ของ params resolve ภายใน act เดียวกัน
    await Promise.resolve();
  });
}

async function enterEditMode() {
  const editButtons = await screen.findAllByRole('button', {
    name: /แก้ไขผลการประเมิน/,
  });
  fireEvent.click(editButtons[0]);
  await waitFor(() => {
    expect(scoreOption().disabled).toBe(false);
  });
}

function scoreOption(): HTMLButtonElement {
  return document.getElementById('score-option-1') as HTMLButtonElement;
}

// เลือกตัวเลือกคะแนนจาก dropdown (แทนการพิมพ์ตัวเลขในช่อง score-input เดิม)
async function selectScoreOption(label: RegExp) {
  fireEvent.click(scoreOption());
  fireEvent.click(await screen.findByRole('option', { name: label }));
  await waitFor(() => {
    expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(evaluationService.fetchApplicantDetail).mockResolvedValue(
    applicantDetail,
  );
  vi.mocked(evaluationService.fetchMyEvaluation).mockResolvedValue(
    buildEvaluation(),
  );
});

describe('Evaluator scoring page — edit after submit (Step 10.4)', () => {
  it('แสดงปุ่มแก้ไขเมื่อ canEdit = true และ dropdown ยังถูกล็อกก่อนเข้า edit mode', async () => {
    await renderPage();

    const editButtons = await screen.findAllByRole('button', {
      name: /แก้ไขผลการประเมิน/,
    });
    expect(editButtons.length).toBeGreaterThanOrEqual(1);
    expect(scoreOption().disabled).toBe(true);
  });

  it('ไม่แสดงปุ่มแก้ไขเมื่อ canEdit = false', async () => {
    vi.mocked(evaluationService.fetchMyEvaluation).mockResolvedValue(
      buildEvaluation({ canEdit: false }),
    );

    await renderPage();

    await screen.findByText(/ส่งผลการประเมินแล้ว/);
    expect(
      screen.queryByRole('button', { name: /แก้ไขผลการประเมิน/ }),
    ).not.toBeInTheDocument();
  });

  it('กดแก้ไขแล้วเข้า edit mode ทันที: เปิด dropdown, ซ่อนปุ่มส่ง, แสดงปุ่มบันทึก/ยกเลิก และ badge กำลังแก้ไข', async () => {
    await renderPage();
    await enterEditMode();

    expect(screen.getByText('กำลังแก้ไข')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /ส่งผลการประเมิน/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /บันทึกการแก้ไข/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /ยกเลิก/ }),
    ).toBeInTheDocument();
  });

  it('edit mode ปิด auto-save: แก้คะแนนแล้วไม่เรียก PUT และแสดงสถานะยังไม่บันทึก', async () => {
    await renderPage();
    await enterEditMode();

    await selectScoreOption(/ดี \(8 คะแนน\)/);

    expect(screen.getByText('มีการแก้ไขที่ยังไม่บันทึก')).toBeInTheDocument();
    expect(evaluationService.saveMyEvaluation).not.toHaveBeenCalled();
  });

  it('บันทึกการแก้ไขเปิด Modal สรุปคะแนนก่อนเรียก PATCH แล้วกลับหน้าอ่านอย่างเดียว', async () => {
    vi.mocked(evaluationService.updateMyEvaluation).mockResolvedValue(
      buildEvaluation(),
    );

    await renderPage();
    await enterEditMode();

    // 8 -> 5 เพื่อให้ optionId ตรงกับ option id 1 (คะแนน 5)
    await selectScoreOption(/ดี \(8 คะแนน\)/);
    await selectScoreOption(/ดีมาก \(5 คะแนน\)/);

    fireEvent.click(
      screen.getByRole('button', { name: /บันทึกการแก้ไข/ }),
    );

    expect(
      await screen.findByText('ยืนยันการบันทึกการแก้ไขผลการประเมิน'),
    ).toBeInTheDocument();
    expect(evaluationService.updateMyEvaluation).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole('button', { name: /ยืนยันบันทึกการแก้ไข/ }),
    );

    await waitFor(() => {
      expect(evaluationService.updateMyEvaluation).toHaveBeenCalledWith(
        2,
        expect.arrayContaining([
          expect.objectContaining({
            subCriteriaId: 1,
            score: 5,
            optionId: 1,
          }),
        ]),
      );
    });

    const editButtonsAfter = await screen.findAllByRole('button', {
      name: /แก้ไขผลการประเมิน/,
    });
    expect(editButtonsAfter.length).toBeGreaterThanOrEqual(1);
    expect(evaluationService.saveMyEvaluation).not.toHaveBeenCalled();
  });

  it('ยกเลิกแล้วยืนยัน -> refetch และคืนค่าเดิม', async () => {
    await renderPage();
    await enterEditMode();

    await selectScoreOption(/พอใช้ \(9 คะแนน\)/);
    fireEvent.click(screen.getByRole('button', { name: /ยกเลิก/ }));

    expect(await screen.findByText('ยกเลิกการแก้ไข?')).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'ทิ้งการแก้ไข' }),
    );

    await waitFor(() => {
      expect(evaluationService.fetchMyEvaluation).toHaveBeenCalledTimes(2);
    });
    await waitFor(() => {
      expect(scoreOption()).toHaveTextContent('ดีมาก (5 คะแนน)');
    });
    const editButtonsAfter = await screen.findAllByRole('button', {
      name: /แก้ไขผลการประเมิน/,
    });
    expect(editButtonsAfter.length).toBeGreaterThanOrEqual(1);
  });

  it('PATCH ตอบ ROUND_CLOSED -> refetch และกลับเป็นหน้าอ่านอย่างเดียว', async () => {
    vi.mocked(evaluationService.fetchMyEvaluation)
      .mockResolvedValueOnce(buildEvaluation())
      .mockResolvedValueOnce(
        buildEvaluation({ canEdit: false, isLocked: true }),
      );
    vi.mocked(evaluationService.updateMyEvaluation).mockRejectedValue(
      new ApiError('รอบทุนนี้ถูกปิดแล้ว', 409, 'ROUND_CLOSED'),
    );

    await renderPage();
    await enterEditMode();

    await selectScoreOption(/ดี \(8 คะแนน\)/);
    fireEvent.click(
      screen.getByRole('button', { name: /บันทึกการแก้ไข/ }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: /ยืนยันบันทึกการแก้ไข/ }),
    );

    await waitFor(() => {
      expect(evaluationService.updateMyEvaluation).toHaveBeenCalled();
    });
    expect(
      await screen.findByText(/รอบทุนนี้ถูกปิดแล้ว/),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: /แก้ไขผลการประเมิน/ }),
      ).not.toBeInTheDocument();
    });
    expect(
      screen.queryByRole('button', { name: /บันทึกการแก้ไข/ }),
    ).not.toBeInTheDocument();
  });

  it('PATCH ตอบ SCORES_INCOMPLETE -> แสดงหัวข้อที่ขาดและยังอยู่ใน edit mode', async () => {
    vi.mocked(evaluationService.updateMyEvaluation).mockRejectedValue(
      new ApiError('ยังกรอกคะแนนไม่ครบ', 422, 'SCORES_INCOMPLETE', {
        items: ['ผลการเรียน'],
      }),
    );

    await renderPage();
    await enterEditMode();

    await selectScoreOption(/ดี \(8 คะแนน\)/);
    fireEvent.click(
      screen.getByRole('button', { name: /บันทึกการแก้ไข/ }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: /ยืนยันบันทึกการแก้ไข/ }),
    );

    expect(
      await screen.findByText(/หัวข้อที่ยังไม่มีคะแนน: ผลการเรียน/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /บันทึกการแก้ไข/ }),
    ).toBeInTheDocument();
  });
});
