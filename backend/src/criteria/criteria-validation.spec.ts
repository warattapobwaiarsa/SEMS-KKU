import { SubCriteriaType } from '../generated/prisma/client';
import {
  validateCriteriaTotals,
  validateSubCriteriaOptions,
} from './sub-criteria-options.util';
import { BusinessException } from '../common/http-exception.filter';

function expectBusinessErrorCode(
  callback: () => void,
  errorCode: string,
): void {
  try {
    callback();
    throw new Error(`Expected ${errorCode} to be thrown`);
  } catch (error) {
    expect(error).toBeInstanceOf(BusinessException);
    expect((error as BusinessException).errorCode).toBe(errorCode);
  }
}

describe('criteria validation', () => {
  it('accepts scored criteria whose total equals target score', () => {
    expect(() =>
      validateCriteriaTotals(
        [
          { title: 'A', type: SubCriteriaType.SCORED, maxScore: 60 },
          { title: 'B', type: SubCriteriaType.SCORED, maxScore: 40 },
          { title: 'Text', type: SubCriteriaType.TEXT },
        ],
        100,
      ),
    ).not.toThrow();
  });

  it.each([1, 1000])('accepts target score boundary %i', (targetScore) => {
    expect(() =>
      validateCriteriaTotals(
        [{ type: SubCriteriaType.SCORED, maxScore: targetScore }],
        targetScore,
      ),
    ).not.toThrow();
  });

  it.each([0, 1001, 1.5])('rejects invalid target score %s', (targetScore) => {
    expectBusinessErrorCode(
      () =>
        validateCriteriaTotals(
          [{ type: SubCriteriaType.SCORED, maxScore: 100 }],
          targetScore,
        ),
      'TARGET_SCORE_OUT_OF_RANGE',
    );
  });

  it('requires at least one scored sub-criteria', () => {
    expectBusinessErrorCode(
      () =>
        validateCriteriaTotals(
          [{ type: SubCriteriaType.TEXT, title: 'Text' }],
          100,
        ),
      'SCORED_CRITERIA_REQUIRED',
    );
  });

  it('rejects scored totals that do not equal the target', () => {
    expectBusinessErrorCode(
      () =>
        validateCriteriaTotals(
          [{ type: SubCriteriaType.SCORED, maxScore: 80 }],
          100,
        ),
      'CRITERIA_SUM_NOT_TARGET',
    );
  });

  it.each([0, 101, 10.5])('rejects invalid maximum score %s', (maxScore) => {
    expectBusinessErrorCode(
      () =>
        validateCriteriaTotals(
          [{ type: SubCriteriaType.SCORED, maxScore }],
          100,
        ),
      'MAX_SCORE_OUT_OF_RANGE',
    );
  });

  it('rejects duplicate dropdown labels', () => {
    expectBusinessErrorCode(
      () =>
        validateSubCriteriaOptions([
          {
            title: 'A',
            type: SubCriteriaType.SCORED,
            maxScore: 50,
            options: [
              { label: 'Good', score: 50 },
              { label: 'Good', score: 40 },
            ],
          },
        ]),
      'BAD_REQUEST',
    );
  });

  it.each([-1, 51, 10.5])('rejects invalid dropdown score %s', (score) => {
    expectBusinessErrorCode(
      () =>
        validateSubCriteriaOptions([
          {
            title: 'A',
            type: SubCriteriaType.SCORED,
            maxScore: 50,
            options: [{ label: 'Invalid', score }],
          },
        ]),
      'SCORE_OUT_OF_RANGE',
    );
  });

  it('rejects dropdown options on text sub-criteria', () => {
    expectBusinessErrorCode(
      () =>
        validateSubCriteriaOptions([
          {
            title: 'Text',
            type: SubCriteriaType.TEXT,
            options: [{ label: 'Invalid', score: 10 }],
          },
        ]),
      'OPTIONS_ONLY_ON_SCORED',
    );
  });

  it('rejects blank dropdown labels', () => {
    expectBusinessErrorCode(
      () =>
        validateSubCriteriaOptions([
          {
            title: 'A',
            type: SubCriteriaType.SCORED,
            maxScore: 50,
            options: [{ label: '   ', score: 10 }],
          },
        ]),
      'BAD_REQUEST',
    );
  });
});
