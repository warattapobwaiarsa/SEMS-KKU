import { EvaluationStatus } from '../generated/prisma/client';
import { calculateFinalScore, formatScoreDisplay } from './final-score';

describe('calculateFinalScore', () => {
  it('returns zero when no submitted evaluation exists', () => {
    expect(
      calculateFinalScore([{ status: EvaluationStatus.DRAFT, totalScore: 95 }]),
    ).toEqual({ average: 0, count: 0, display: '0.00' });
  });

  it('averages submitted evaluations with equal weight', () => {
    const result = calculateFinalScore([
      { status: EvaluationStatus.SUBMITTED, totalScore: 80 },
      { status: EvaluationStatus.SUBMITTED, totalScore: 100 },
      { status: EvaluationStatus.DRAFT, totalScore: 100 },
    ]);

    expect(result.average).toBe(90);
    expect(result.count).toBe(2);
    expect(result.display).toBe('90.00');
  });

  it('formats two decimal places', () => {
    expect(formatScoreDisplay(82.5)).toBe('82.50');
  });
});
