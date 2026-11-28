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

function value(optionId = ''): ScoreFormValue {
  return { score: '', comment: '', textValue: '', optionId };
}

describe('ScoreInputRow (Feature 1 dropdown)', () => {
  it('เกณฑ์ย่อยที่มี options แสดง dropdown "label (N คะแนน)" และส่ง optionId + score', () => {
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
    fireEvent.click(screen.getByRole('button', { name: /เลือกตัวเลือกคะแนน/ }));

    const option = screen.getByText('พักกับครอบครัว (5 คะแนน)');
    fireEvent.click(option);

    expect(onOptionChange).toHaveBeenCalledWith(7, '2', '5');
  });

  it('โหมดอ่านอย่างเดียวแสดงชื่อตัวเลือกที่เลือกและกดแก้ไม่ได้', () => {
    render(
      <ScoreInputRow
        index={1}
        item={{ ...item(true), score: 10, optionId: 1 }}
        value={{ ...value('1'), score: '10' }}
        scoreError={null}
        readOnly
        onChange={vi.fn()}
      />,
    );

    const trigger = screen.getByRole('button', {
      name: /หอในมหาวิทยาลัย \(10 คะแนน\)/,
    });
    expect(trigger).toBeDisabled();
  });

  it('เกณฑ์ย่อยที่ไม่มี options ยังใช้ช่องกรอกตัวเลข (fallback)', () => {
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
      screen.queryByRole('button', { name: /เลือกตัวเลือกคะแนน/ }),
    ).not.toBeInTheDocument();
  });
});
