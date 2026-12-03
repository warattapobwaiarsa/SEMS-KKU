import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { ApplicantScoreDetailModal } from './applicant-score-detail-modal';
import * as resultsService from '@/services/evaluation-results.service';

vi.mock('@/services/evaluation-results.service', () => ({
  fetchApplicantEvaluationResults: vi.fn(),
}));

describe('ApplicantScoreDetailModal', () => {
  it('renders all evaluators side-by-side on the same view for comparison', async () => {
    vi.mocked(resultsService.fetchApplicantEvaluationResults).mockResolvedValueOnce({
      applicant: {
        id: 1,
        roundId: 10,
        studentCode: '663040101-2',
        titlePrefix: 'นาย',
        firstName: 'กิตติพงศ์',
        lastName: 'ใจดี',
        faculty: 'วิศวกรรมศาสตร์',
        major: 'วิศวกรรมคอมพิวเตอร์',
        studyYear: 2,
        gpa: 3.68,
      },
      round: {
        id: 10,
        name: 'ทุนทดสอบ',
        academicYear: 2569,
        semester: 1,
        status: 'CLOSED',
      },
      finalScore: { average: 87.5, count: 2, display: '87.50' },
      evaluations: [
        {
          evaluatorId: 1,
          evaluatorName: 'ผศ.ดร.สมชาย ใจดี',
          evaluatorEmail: 'somchai@kku.ac.th',
          submittedAt: '2026-12-01T10:00:00.000Z',
          totalScore: 90,
          items: [
            {
              subCriteriaId: 11,
              title: 'ความจำเป็นทางเศรษฐกิจ',
              type: 'SCORED',
              maxScore: 50,
              allowComment: true,
              score: 45,
              comment: 'รายได้น้อย',
              textValue: null,
            },
          ],
        },
        {
          evaluatorId: 2,
          evaluatorName: 'รศ.ดร.วิภาดา รักเรียน',
          evaluatorEmail: 'wipada@kku.ac.th',
          submittedAt: '2026-12-01T11:00:00.000Z',
          totalScore: 85,
          items: [
            {
              subCriteriaId: 11,
              title: 'ความจำเป็นทางเศรษฐกิจ',
              type: 'SCORED',
              maxScore: 50,
              allowComment: true,
              score: 40,
              comment: null,
              textValue: null,
            },
          ],
        },
      ],
    });

    render(
      <ApplicantScoreDetailModal
        applicantId={1}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('ผศ.ดร.สมชาย ใจดี')).toBeInTheDocument();
      expect(screen.getByText('รศ.ดร.วิภาดา รักเรียน')).toBeInTheDocument();
    });

    // Both evaluators' scores and totals are visible simultaneously without switching tabs
    expect(screen.getByText('45')).toBeInTheDocument();
    expect(screen.getByText('40')).toBeInTheDocument();
    expect(screen.getByText('90 คะแนน')).toBeInTheDocument();
    expect(screen.getByText('85 คะแนน')).toBeInTheDocument();
    expect(screen.getByText('42.50')).toBeInTheDocument();
  });
});
