import { SubCriteriaType } from '../generated/prisma/client';
import { AppException } from '../common/exceptions/app.exception';
import { EvaluationItemScoreDto } from './dto/save-my-evaluation.dto';
import {
  SubCriteriaRow,
  validateEvaluationItems,
} from './evaluation-item-validation';

const scoredCriterion: SubCriteriaRow = {
  id: 1,
  title: 'Academic performance',
  type: SubCriteriaType.SCORED,
  maxScore: 10,
  allowComment: true,
  sortOrder: 1,
  options: [],
};

const textCriterion: SubCriteriaRow = {
  id: 2,
  title: 'Additional information',
  type: SubCriteriaType.TEXT,
  maxScore: null,
  allowComment: false,
  sortOrder: 2,
  options: [],
};

function expectAppErrorCode(callback: () => void, errorCode: string): void {
  try {
    callback();
    throw new Error(`Expected ${errorCode} to be thrown`);
  } catch (error) {
    expect(error).toBeInstanceOf(AppException);
    expect((error as AppException).errorCode).toBe(errorCode);
  }
}

describe('validateEvaluationItems', () => {
  it.each([-1, 10.5, 11])('rejects invalid score %s', (score) => {
    expectAppErrorCode(
      () =>
        validateEvaluationItems(
          [{ subCriteriaId: 1, score }],
          [scoredCriterion],
        ),
      'SCORE_OUT_OF_RANGE',
    );
  });

  it('accepts score boundaries', () => {
    expect(
      validateEvaluationItems(
        [
          { subCriteriaId: 1, score: 0 },
          { subCriteriaId: 1, score: 10 },
        ],
        [scoredCriterion],
      ),
    ).toEqual(new Map());
  });

  it('rejects unknown criteria, score/text type mismatches and disallowed comments', () => {
    const cases: Array<{
      item: EvaluationItemScoreDto;
      criteria: SubCriteriaRow[];
      errorCode: string;
    }> = [
      {
        item: { subCriteriaId: 99 },
        criteria: [scoredCriterion],
        errorCode: 'BAD_REQUEST',
      },
      {
        item: { subCriteriaId: 2, score: 1 },
        criteria: [textCriterion],
        errorCode: 'BAD_REQUEST',
      },
      {
        item: { subCriteriaId: 2, comment: 'comment' },
        criteria: [textCriterion],
        errorCode: 'BAD_REQUEST',
      },
      {
        item: { subCriteriaId: 1, textValue: 'text' },
        criteria: [scoredCriterion],
        errorCode: 'BAD_REQUEST',
      },
    ];

    for (const testCase of cases) {
      expectAppErrorCode(
        () => validateEvaluationItems([testCase.item], testCase.criteria),
        testCase.errorCode,
      );
    }

    expect(
      validateEvaluationItems(
        [{ subCriteriaId: 2, textValue: 'accepted' }],
        [textCriterion],
      ),
    ).toEqual(new Map());
  });

  it('derives score and option ID from an owned option', () => {
    const criterion = {
      ...scoredCriterion,
      options: [
        { id: 10, label: 'Meets', score: 8, sortOrder: 1 },
        { id: 11, label: 'Exceeds', score: 10, sortOrder: 2 },
      ],
    };

    expect(
      validateEvaluationItems(
        [{ subCriteriaId: 1, optionId: 10 }],
        [criterion],
      ),
    ).toEqual(new Map([[1, { score: 8, optionId: 10 }]]));
  });

  it('rejects an option that belongs to a different criterion', () => {
    const criterion = {
      ...scoredCriterion,
      options: [{ id: 10, label: 'Meets', score: 8, sortOrder: 1 }],
    };

    expectAppErrorCode(
      () =>
        validateEvaluationItems(
          [{ subCriteriaId: 1, optionId: 99 }],
          [criterion],
        ),
      'OPTION_MISMATCH',
    );
  });

  it('retains option IDs only when the submitted score uniquely matches', () => {
    const criterion = {
      ...scoredCriterion,
      options: [
        { id: 10, label: 'Meets', score: 8, sortOrder: 1 },
        { id: 11, label: 'Also meets', score: 8, sortOrder: 2 },
        { id: 12, label: 'Exceeds', score: 10, sortOrder: 3 },
      ],
    };

    expect(
      validateEvaluationItems(
        [
          { subCriteriaId: 1, score: 10 },
          { subCriteriaId: 1, score: 8 },
          { subCriteriaId: 1, score: 8, optionId: 10 },
          { subCriteriaId: 1, score: null },
        ],
        [criterion],
      ),
    ).toEqual(new Map([[1, { score: null, optionId: null }]]));
  });
});
