import { describe, it, expect } from 'vitest';
import type { MyEvaluationItem } from '@/types/evaluation';
import {
  buildInitialValues,
  buildPayload,
  calcTotal,
  validateScores,
} from './evaluator-score-form';

const housingOptions = [
  { id: 1, label: 'หอในมหาวิทยาลัย', score: 10, sortOrder: 1 },
  { id: 2, label: 'พักกับครอบครัว', score: 5, sortOrder: 2 },
  { id: 3, label: 'ค่าเช่ามากกว่า 4000', score: 0, sortOrder: 3 },
];

function scoredItem(
  overrides: Partial<MyEvaluationItem> = {},
): MyEvaluationItem {
  return {
    subCriteriaId: 1,
    score: null,
    comment: null,
    textValue: null,
    optionId: null,
    subCriteria: {
      id: 1,
      title: 'ที่พักอาศัย',
      type: 'SCORED',
      maxScore: 10,
      allowComment: false,
      sortOrder: 1,
      options: [],
    },
    ...overrides,
  };
}

describe('evaluator-score-form (Feature 1)', () => {
  it('ต้องเลือกตัวเลือกเมื่อข้อนั้นมี options และ requireFilled = true', () => {
    const item = scoredItem({
      subCriteria: {
        ...scoredItem().subCriteria,
        options: housingOptions,
      },
    });
    const values = {
      1: { score: '', comment: '', textValue: '', optionId: '' },
    };

    expect(validateScores(values, [item], true)[1]).toBe(
      'กรุณาเลือกตัวเลือกคะแนนในข้อนี้',
    );
    expect(validateScores(values, [item], false)).toEqual({});
  });

  it('ผ่าน validation เมื่อเลือกตัวเลือกแล้ว', () => {
    const item = scoredItem({
      subCriteria: {
        ...scoredItem().subCriteria,
        options: housingOptions,
      },
    });
    const values = {
      1: { score: '5', comment: '', textValue: '', optionId: '2' },
    };

    expect(validateScores(values, [item], true)).toEqual({});
  });

  it('buildPayload ส่ง optionId แทน score สำหรับข้อที่มีตัวเลือก', () => {
    const item = scoredItem({
      subCriteria: {
        ...scoredItem().subCriteria,
        options: housingOptions,
      },
    });
    const values = {
      1: { score: '5', comment: '', textValue: '', optionId: '2' },
    };

    const payload = buildPayload(values, [item]);

    expect(payload).toEqual([{ subCriteriaId: 1, optionId: 2 }]);
    expect(payload[0].score).toBeUndefined();
  });

  it('buildPayload ส่ง optionId = null เมื่อยังไม่เลือก (ล้างคำตอบ)', () => {
    const item = scoredItem({
      subCriteria: {
        ...scoredItem().subCriteria,
        options: housingOptions,
      },
    });

    expect(
      buildPayload(
        { 1: { score: '', comment: '', textValue: '', optionId: '' } },
        [item],
      ),
    ).toEqual([{ subCriteriaId: 1, optionId: null }]);
  });

  it('buildPayload ยังส่ง score สำหรับข้อที่ไม่มีตัวเลือก (fallback)', () => {
    const values = {
      1: { score: '7', comment: '', textValue: '', optionId: '' },
    };

    expect(buildPayload(values, [scoredItem()])).toEqual([
      { subCriteriaId: 1, score: 7 },
    ]);
  });

  it('buildInitialValues เติม optionId จากผลที่บันทึกไว้ และค่าว่างเมื่อ null', () => {
    const saved = scoredItem({ score: 10, optionId: 1 });
    const empty = scoredItem({ subCriteriaId: 2 });

    expect(buildInitialValues([saved, empty])).toEqual({
      1: { score: '10', comment: '', textValue: '', optionId: '1' },
      2: { score: '', comment: '', textValue: '', optionId: '' },
    });
  });

  it('calcTotal ใช้คะแนนของตัวเลือกที่เลือก (score ถูก sync มาจาก option)', () => {
    const item = scoredItem({
      subCriteria: {
        ...scoredItem().subCriteria,
        options: housingOptions,
      },
    });
    const values = {
      1: { score: '5', comment: '', textValue: '', optionId: '2' },
    };

    expect(calcTotal(values, [item])).toEqual({ total: 5, maxTotal: 10 });
  });
});
