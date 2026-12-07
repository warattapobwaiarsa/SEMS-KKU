import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  CriteriaOptionsEditor,
  validateSubCriteriaOptions,
} from './criteria-options-editor';

describe('CriteriaOptionsEditor (Feature 1)', () => {
  it('ผ่านเมื่อไม่มีตัวเลือก (ใช้ช่องกรอกตัวเลขเหมือนเดิม)', () => {
    expect(validateSubCriteriaOptions([], 10)).toBeNull();
  });

  it('ปฏิเสธชื่อตัวเลือกว่าง', () => {
    expect(
      validateSubCriteriaOptions([{ label: '   ', score: 0 }], 10),
    ).toContain('ห้ามเว้นว่าง');
  });

  it('ปฏิเสธชื่อตัวเลือกซ้ำในเกณฑ์ย่อยเดียวกัน', () => {
    expect(
      validateSubCriteriaOptions(
        [
          { label: 'หอใน', score: 10 },
          { label: 'หอใน', score: 5 },
        ],
        10,
      ),
    ).toContain('ซ้ำกัน');
  });

  it('ปฏิเสธคะแนนที่ไม่ใช่จำนวนเต็มหรือเกิน maxScore', () => {
    expect(
      validateSubCriteriaOptions([{ label: 'A', score: 10.5 }], 10),
    ).toContain('จำนวนเต็ม');
    expect(
      validateSubCriteriaOptions([{ label: 'A', score: -1 }], 10),
    ).toContain('จำนวนเต็ม');
    expect(
      validateSubCriteriaOptions([{ label: 'A', score: 11 }], 10),
    ).toContain('0 ถึง 10');
  });

  it('ผ่านเมื่อชื่อไม่ซ้ำและคะแนนอยู่ในช่วง 0..maxScore', () => {
    expect(
      validateSubCriteriaOptions(
        [
          { label: 'หอในมหาวิทยาลัย', score: 10 },
          { label: 'พักกับครอบครัว', score: 5 },
          { label: 'ค่าเช่ามากกว่า 4000', score: 0 },
        ],
        10,
      ),
    ).toBeNull();
  });

  it('เพิ่ม/ลบ/สลับลำดับตัวเลือกผ่าน onChange และปิดการแก้ไขเมื่อ disabled', () => {
    const onChange = vi.fn();
    const options = [
      { label: 'A', score: 10 },
      { label: 'B', score: 5 },
    ];

    const { rerender } = render(
      <CriteriaOptionsEditor options={options} maxScore={10} onChange={onChange} />,
    );

    fireEvent.click(screen.getByRole('button', { name: /เพิ่มตัวเลือกคะแนน/ }));
    expect(onChange).toHaveBeenLastCalledWith([...options, { label: '', score: 0 }]);

    fireEvent.click(screen.getByRole('button', { name: 'เลื่อนตัวเลือกที่ 2 ขึ้น' }));
    expect(onChange).toHaveBeenLastCalledWith([
      { label: 'B', score: 5 },
      { label: 'A', score: 10 },
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'ลบตัวเลือกที่ 1' }));
    expect(onChange).toHaveBeenLastCalledWith([{ label: 'B', score: 5 }]);

    onChange.mockClear();
    rerender(
      <CriteriaOptionsEditor
        options={options}
        maxScore={10}
        disabled
        onChange={onChange}
      />,
    );
    expect(
      screen.queryByRole('button', { name: /เพิ่มตัวเลือกคะแนน/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'ลบตัวเลือกที่ 1' }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText('ชื่อตัวเลือกที่ 1')).toBeDisabled();
    expect(screen.getByLabelText('คะแนนตัวเลือกที่ 1')).toBeDisabled();
  });

  it('ปิดปุ่มเพิ่มตัวเลือกและแสดงคำเตือนเมื่อยังไม่กำหนดคะแนนเต็ม (maxScore <= 0)', () => {
    render(<CriteriaOptionsEditor options={[]} maxScore={0} onChange={vi.fn()} />);

    expect(
      screen.getByRole('button', { name: /เพิ่มตัวเลือกคะแนน/ }),
    ).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent(
      /กรุณากำหนดคะแนนเต็มของข้อย่อยให้มากกว่า 0/,
    );
  });

  it('เลื่อน scroll ขณะโฟกัสช่องคะแนนแล้วช่องเสียโฟกัสทันที (ค่าคะแนนไม่เปลี่ยน)', () => {
    render(
      <CriteriaOptionsEditor
        options={[{ label: 'A', score: 5 }]}
        maxScore={10}
        onChange={vi.fn()}
      />,
    );

    const scoreInput = screen.getByLabelText('คะแนนตัวเลือกที่ 1');
    scoreInput.focus();
    expect(scoreInput).toHaveFocus();

    fireEvent.wheel(scoreInput);

    expect(scoreInput).not.toHaveFocus();
  });
});
