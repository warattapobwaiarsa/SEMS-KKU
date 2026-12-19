import { describe, expect, it } from 'vitest';
import {
  buildPayload,
  calcTotal,
  matchOptionId,
  validateScores,
} from './evaluator-score-form';
import type { MyEvaluationItem } from '@/types/evaluation';
import type { ScoreFormValues } from '@/components/evaluator/score-input-row';

const options = [
  { id: 10, label: 'ดีมาก', score: 10, sortOrder: 1 },
  { id: 11, label: 'ดี', score: 8, sortOrder: 2 },
  { id: 12, label: 'ผ่าน', score: 8, sortOrder: 3 },
];

function makeItem(overrides: Partial<MyEvaluationItem['subCriteria']> = {}): MyEvaluationItem {
  return {
    subCriteriaId: 1,
    score: null,
    comment: null,
    textValue: null,
    optionId: null,
    subCriteria: {
      id: 1,
      title: 'ทดสอบ',
      type: 'SCORED',
      maxScore: 10,
      allowComment: false,
      sortOrder: 1,
      options,
      ...overrides,
    },
  };
}

function valuesFor(score: string, optionId = ''): ScoreFormValues {
  return { 1: { score, comment: '', textValue: '', optionId } };
}

describe('matchOptionId', () => {
  it('returns the option when exactly one option matches the score', () => {
    expect(matchOptionId('10', options, '')).toBe('10');
  });

  it('returns empty string for a custom score that matches no option', () => {
    expect(matchOptionId('7', options, '')).toBe('');
  });

  it('keeps the selected option when several options share the score', () => {
    expect(matchOptionId('8', options, '12')).toBe('12');
    expect(matchOptionId('8', options, '')).toBe('');
  });

  it('returns empty string for an empty score', () => {
    expect(matchOptionId('', options, '10')).toBe('');
  });
});

describe('buildPayload', () => {
  it('sends optionId null when the evaluator enters a custom score', () => {
    const payload = buildPayload(valuesFor('7'), [makeItem()]);
    expect(payload[0].score).toBe(7);
    expect(payload[0].optionId).toBeNull();
  });

  it('sends the matching optionId when the typed score matches a unique guide option', () => {
    const payload = buildPayload(valuesFor('10'), [makeItem()]);
    expect(payload[0].score).toBe(10);
    expect(payload[0].optionId).toBe(10);
  });

  it('sends null score and optionId when the input is cleared', () => {
    const payload = buildPayload(valuesFor(''), [makeItem()]);
    expect(payload[0].score).toBeNull();
    expect(payload[0].optionId).toBeNull();
  });

  it('sends the score without optionId when the sub-criterion has no guide', () => {
    const payload = buildPayload(valuesFor('6'), [makeItem({ options: [] })]);
    expect(payload[0].score).toBe(6);
    expect(payload[0].optionId).toBeUndefined();
  });
});

describe('validateScores with custom input', () => {
  it('accepts an integer within 0..maxScore', () => {
    expect(validateScores(valuesFor('7'), [makeItem()], true)).toEqual({});
  });

  it('rejects a decimal, negative, over-max or empty required score', () => {
    expect(validateScores(valuesFor('7.5'), [makeItem()])).toHaveProperty('1');
    expect(validateScores(valuesFor('-1'), [makeItem()])).toHaveProperty('1');
    expect(validateScores(valuesFor('11'), [makeItem()])).toHaveProperty('1');
    expect(validateScores(valuesFor(''), [makeItem()], true)).toHaveProperty('1');
  });
});

describe('calcTotal with custom input', () => {
  it('adds a custom score to the total', () => {
    expect(calcTotal(valuesFor('7'), [makeItem()])).toEqual({ total: 7, maxTotal: 10 });
  });
});
