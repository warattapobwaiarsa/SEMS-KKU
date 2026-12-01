import { describe, it, expect } from 'vitest';
import type { MyEvaluationItem } from '@/types/evaluation';
import {
  buildInitialValues,
  buildPayload,
  calcTotal,
  matchOptionId,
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

function itemWithOptions(): MyEvaluationItem {
  return scoredItem({
    subCriteria: { ...scoredItem().subCriteria, options: housingOptions },
  });
}

describe('evaluator-score-form (preset dropdown + free score)', () => {
  it('ต้องกรอกคะแนนเมื่อข้อนั้นมี options และ requireFilled = true (ไม่ได้บังคับให้เลือก preset)', () => {
    const values = {
      1: { score: '', comment: '', textValue: '', optionId: '' },
    };

    expect(validateScores(values, [itemWithOptions()], true)[1]).toBe(
      'กรุณาเลือกคะแนนในข้อนี้ (เต็ม 10 คะแนน)',
    );
    expect(validateScores(values, [itemWithOptions()], false)).toEqual({});
  });

  it('ผ่าน validation เมื่อเลือก preset (คะแนนถูกเติมแล้ว)', () => {
    const values = {
      1: { score: '5', comment: '', textValue: '', optionId: '2' },
    };

    expect(validateScores(values, [itemWithOptions()], true)).toEqual({});
  });

  it('ผ่าน validation เมื่อกรอกคะแนนกำหนดเองที่ไม่ตรงกับ option ไหน', () => {
    const values = {
      1: { score: '7', comment: '', textValue: '', optionId: '' },
    };

    expect(validateScores(values, [itemWithOptions()], true)).toEqual({});
  });

  it('ยังตรวจช่วงคะแนนของข้อที่มี options เหมือนข้อทั่วไป', () => {
    const values = {
      1: { score: '11', comment: '', textValue: '', optionId: '' },
    };

    expect(validateScores(values, [itemWithOptions()], true)[1]).toBe(
      'คะแนนต้องไม่เกิน 10 คะแนน',
    );
  });

  it('buildPayload ส่ง score และ optionId ที่ตรงกับคะแนน', () => {
    const values = {
      1: { score: '5', comment: '', textValue: '', optionId: '2' },
    };

    expect(buildPayload(values, [itemWithOptions()])).toEqual([
      { subCriteriaId: 1, score: 5, optionId: 2 },
    ]);
  });

  it('buildPayload หา optionId ให้เองเมื่อคะแนนตรงกับ option เดียว', () => {
    const values = {
      1: { score: '5', comment: '', textValue: '', optionId: '' },
    };

    expect(buildPayload(values, [itemWithOptions()])).toEqual([
      { subCriteriaId: 1, score: 5, optionId: 2 },
    ]);
  });

  it('buildPayload ส่ง optionId = null เมื่อคะแนนกำหนดเองไม่ตรงกับ option', () => {
    const values = {
      1: { score: '7', comment: '', textValue: '', optionId: '' },
    };

    expect(buildPayload(values, [itemWithOptions()])).toEqual([
      { subCriteriaId: 1, score: 7, optionId: null },
    ]);
  });

  it('buildPayload ส่ง score = null เมื่อยังไม่ได้กรอก (ไม่ส่ง optionId ค้าง)', () => {
    expect(
      buildPayload(
        { 1: { score: '', comment: '', textValue: '', optionId: '2' } },
        [itemWithOptions()],
      ),
    ).toEqual([{ subCriteriaId: 1, score: null, optionId: null }]);
  });

  it('buildPayload ยังส่ง score อย่างเดียวสำหรับข้อที่ไม่มีตัวเลือก (fallback)', () => {
    const values = {
      1: { score: '7', comment: '', textValue: '', optionId: '' },
    };

    expect(buildPayload(values, [scoredItem()])).toEqual([
      { subCriteriaId: 1, score: 7 },
    ]);
  });

  it('buildInitialValues เติม score และ optionId จากผลที่บันทึกไว้', () => {
    const saved = scoredItem({ score: 10, optionId: 1 });
    const empty = scoredItem({ subCriteriaId: 2 });

    expect(buildInitialValues([saved, empty])).toEqual({
      1: { score: '10', comment: '', textValue: '', optionId: '1' },
      2: { score: '', comment: '', textValue: '', optionId: '' },
    });
  });

  it('calcTotal ใช้คะแนนที่กรอกจริง รวมถึงคะแนนกำหนดเอง', () => {
    const values = {
      1: { score: '7', comment: '', textValue: '', optionId: '' },
    };

    expect(calcTotal(values, [itemWithOptions()])).toEqual({
      total: 7,
      maxTotal: 10,
    });
  });
});

describe('matchOptionId (deterministic preset matching)', () => {
  const duplicateOptions = [
    { id: 1, label: 'A', score: 5, sortOrder: 1 },
    { id: 2, label: 'B', score: 5, sortOrder: 2 },
  ];

  it('คืน option เดียวที่คะแนนตรงกัน', () => {
    expect(matchOptionId('5', housingOptions, '')).toBe('2');
  });

  it('คืนค่าว่างเมื่อคะแนนไม่ตรงกับ option ใด (กำหนดเอง)', () => {
    expect(matchOptionId('7', housingOptions, '')).toBe('');
  });

  it('คืนค่าว่างเมื่อคะแนนว่าง', () => {
    expect(matchOptionId('', housingOptions, '1')).toBe('');
  });

  it('หลาย option คะแนนเท่ากันแต่ยังไม่เคยเลือก -> กำหนดเอง', () => {
    expect(matchOptionId('5', duplicateOptions, '')).toBe('');
  });

  it('หลาย option คะแนนเท่ากันและเลือกไว้แล้ว -> คงตัวเลือกเดิม', () => {
    expect(matchOptionId('5', duplicateOptions, '2')).toBe('2');
    expect(matchOptionId('5', duplicateOptions, '1')).toBe('1');
  });
});
