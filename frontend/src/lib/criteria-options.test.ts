import { describe, expect, it } from 'vitest';
import { validateSubCriteriaOptions } from './criteria-options';

describe('validateSubCriteriaOptions', () => {
  it('คืน null เมื่อไม่มีตัวเลือก', () => {
    expect(validateSubCriteriaOptions([], 15)).toBeNull();
  });

  it('คืน null เมื่อตัวเลือกถูกต้อง', () => {
    expect(
      validateSubCriteriaOptions(
        [
          { label: 'ดีมาก', score: 15 },
          { label: 'พอใช้', score: 0 },
        ],
        15,
      ),
    ).toBeNull();
  });

  it('เตือนเมื่อชื่อตัวเลือกว่าง', () => {
    expect(
      validateSubCriteriaOptions([{ label: '   ', score: 5 }], 15),
    ).toContain('ตัวเลือกที่ 1');
  });

  it('เตือนเมื่อชื่อตัวเลือกซ้ำ', () => {
    expect(
      validateSubCriteriaOptions(
        [
          { label: 'ดี', score: 5 },
          { label: 'ดี', score: 3 },
        ],
        15,
      ),
    ).toContain('ซ้ำกัน');
  });

  it('เตือนเมื่อคะแนนเกินคะแนนเต็ม', () => {
    expect(
      validateSubCriteriaOptions([{ label: 'ดี', score: 16 }], 15),
    ).toContain('0 ถึง 15');
  });

  it('เตือนเมื่อคะแนนไม่ใช่จำนวนเต็มหรือติดลบ', () => {
    expect(
      validateSubCriteriaOptions([{ label: 'ดี', score: 2.5 }], 15),
    ).toContain('จำนวนเต็ม');
    expect(
      validateSubCriteriaOptions([{ label: 'ดี', score: -1 }], 15),
    ).toContain('จำนวนเต็ม');
  });
});
