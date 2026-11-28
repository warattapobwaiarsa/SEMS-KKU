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

describe('ScoreInputRow (score field + preset dropdown)', () => {
  it('เกณฑ์ย่อยที่มี options แสดงทั้งช่องตัวเลขและ dropdown และเลือก preset เติมคะแนน', () => {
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

    // ช่องกรอกคะแนนยังอยู่เสมอ
    expect(screen.getByRole('spinbutton')).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: /เลือกตัวเลือกสำเร็จรูป/ }),
    );

    const option = screen.getByText('พักกับครอบครัว (5 คะแนน)');
    fireEvent.click(option);

    // เลือก preset = เติมคะแนนของตัวเลือกนั้น (แก้ต่อได้)
    expect(onOptionChange).toHaveBeenCalledWith(7, '2', '5');
  });

  it('แก้ตัวเลขให้ไม่ตรงกับ option -> dropdown แสดง "กำหนดเอง"', () => {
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
      screen.getByRole('button', { name: /กำหนดเอง/ }),
    ).toBeInTheDocument();
  });

  it('แก้ตัวเลขให้ตรงกับ option -> dropdown แสดง option นั้น', () => {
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

  it('โหมดอ่านอย่างเดียวแสดงคะแนนและชื่อตัวเลือกที่เลือก และกดแก้ไม่ได้', () => {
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

    expect(screen.getByRole('spinbutton')).toBeDisabled();
    expect(screen.getByRole('spinbutton')).toHaveValue(10);
    const trigger = screen.getByRole('button', {
      name: /หอในมหาวิทยาลัย \(10 คะแนน\)/,
    });
    expect(trigger).toBeDisabled();
  });

  it('เกณฑ์ย่อยที่ไม่มี options ยังใช้ช่องกรอกตัวเลขอย่างเดียว (fallback)', () => {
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

    expect(screen.getByRole('spinbutton')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /เลือกตัวเลือกสำเร็จรูป/ }),
    ).not.toBeInTheDocument();
  });

  it('พิมพ์คะแนนเองได้แม้ข้อนั้นมี options', () => {
    const onChange = vi.fn();
    render(
      <ScoreInputRow
        index={1}
        item={item(true)}
        value={value()}
        scoreError={null}
        readOnly={false}
        onChange={onChange}
        onOptionChange={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByRole('spinbutton'), {
      target: { value: '7' },
    });

    expect(onChange).toHaveBeenCalledWith(7, 'score', '7');
  });
});
