import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ScoreInputRow, type ScoreFormValue } from './score-input-row';
import type { MyEvaluationItem } from '@/types/evaluation';

const options = [
  { id: 1, label: 'หอในมหาวิทยาลัย', score: 10, sortOrder: 1 },
  { id: 2, label: 'พักกับครอบครัว', score: 5, sortOrder: 2 },
];

function item(withOptions: boolean): MyEvaluationItem {
  return {
    subCriteriaId: 7,
    score: null,
    comment: null,
    textValue: null,
    optionId: null,
    subCriteria: {
      id: 7,
      title: 'ที่พักอาศัย',
      type: 'SCORED',
      maxScore: 10,
      allowComment: false,
      sortOrder: 1,
      options: withOptions ? options : [],
    },
  };
}

function value(overrides: Partial<ScoreFormValue> = {}): ScoreFormValue {
  return { score: '', comment: '', textValue: '', optionId: '', ...overrides };
}

describe('ScoreInputRow (Dropdown-only scoring)', () => {
  it('เกณฑ์ย่อยที่มี options แสดงเฉพาะ Dropdown (ไม่มีช่องกรอกตัวเลขและไม่มี "กำหนดเอง")', () => {
    const onOptionChange = vi.fn();
    render(
      <ScoreInputRow
        index={1}
        item={item(true)}
        value={value()}
        scoreError={null}
        readOnly={false}
        onChange={vi.fn()}
        onOptionChange={onOptionChange}
      />,
    );

    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /เลือกระดับคะแนนตาม Guide/ }),
    );
    expect(screen.queryByText('กำหนดเอง')).not.toBeInTheDocument();

    const option = screen.getByText('พักกับครอบครัว (5 คะแนน)');
    fireEvent.click(option);

    expect(onOptionChange).toHaveBeenCalledWith(7, '2', '5');
  });

  it('แสดงตัวเลือกที่ตรงกับคะแนนที่บันทึกไว้ใน Dropdown', () => {
    render(
      <ScoreInputRow
        index={1}
        item={item(true)}
        value={value({ score: '5' })}
        scoreError={null}
        readOnly={false}
        onChange={vi.fn()}
        onOptionChange={vi.fn()}
      />,
    );

    expect(
      screen.getByRole('button', { name: /พักกับครอบครัว \(5 คะแนน\)/ }),
    ).toBeInTheDocument();
  });

  it('คะแนนที่ไม่ตรงกับ option ใดเลยจะแสดงเป็นสถานะยังไม่เลือก', () => {
    render(
      <ScoreInputRow
        index={1}
        item={item(true)}
        value={value({ score: '7' })}
        scoreError={null}
        readOnly={false}
        onChange={vi.fn()}
        onOptionChange={vi.fn()}
      />,
    );

    expect(
      screen.getByRole('button', { name: /เลือกระดับคะแนนตาม Guide/ }),
    ).toBeInTheDocument();
  });

  it('โหมดอ่านอย่างเดียวแสดงชื่อตัวเลือกที่เลือกและกดแก้ไม่ได้', () => {
    render(
      <ScoreInputRow
        index={1}
        item={{ ...item(true), score: 10, optionId: 1 }}
        value={value({ score: '10', optionId: '1' })}
        scoreError={null}
        readOnly
        onChange={vi.fn()}
      />,
    );

    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
    const trigger = screen.getByRole('button', {
      name: /หอในมหาวิทยาลัย \(10 คะแนน\)/,
    });
    expect(trigger).toBeDisabled();
  });

  it('เกณฑ์ย่อยที่ไม่มี options แสดง Alert แจ้งเตือนแทนช่องกรอกตัวเลข', () => {
    render(
      <ScoreInputRow
        index={1}
        item={item(false)}
        value={value()}
        scoreError={null}
        readOnly={false}
        onChange={vi.fn()}
      />,
    );

    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      /ยังไม่ได้กำหนดตัวเลือกคะแนน/,
    );
  });

  it('แสดงข้อความ error และใส่ aria-invalid เมื่อมี scoreError', () => {
    render(
      <ScoreInputRow
        index={1}
        item={item(true)}
        value={value()}
        scoreError="กรุณาเลือกคะแนนในข้อนี้ (เต็ม 10 คะแนน)"
        readOnly={false}
        onChange={vi.fn()}
      />,
    );

    expect(
      screen.getByText('กรุณาเลือกคะแนนในข้อนี้ (เต็ม 10 คะแนน)'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /เลือกระดับคะแนนตาม Guide/ }),
    ).toHaveAttribute('aria-invalid', 'true');
  });
});
