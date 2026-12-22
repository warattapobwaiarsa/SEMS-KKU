import React, { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ScoreInputRow, type ScoreFormValue } from './score-input-row';
import type { MyEvaluationItem } from '@/types/evaluation';

const options = [
  { id: 10, label: 'ดีมาก', score: 10, sortOrder: 1 },
  { id: 11, label: 'ดี', score: 8, sortOrder: 2 },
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
      title: 'คุณภาพงาน',
      type: 'SCORED',
      maxScore: 10,
      allowComment: false,
      sortOrder: 1,
      options,
      ...overrides,
    },
  };
}

function Harness({
  item = makeItem(),
  scoreError = null,
  readOnly = false,
  initialScore = '',
}: {
  item?: MyEvaluationItem;
  scoreError?: string | null;
  readOnly?: boolean;
  initialScore?: string;
}) {
  const [value, setValue] = useState<ScoreFormValue>({
    score: initialScore,
    comment: '',
    textValue: '',
    optionId: '',
  });
  return (
    <ScoreInputRow
      index={1}
      item={item}
      value={value}
      scoreError={scoreError}
      readOnly={readOnly}
      onChange={(_id, field, next) => setValue((prev) => ({ ...prev, [field]: next }))}
      onOptionChange={(_id, optionId, score) =>
        setValue((prev) => ({ ...prev, optionId, score }))
      }
    />
  );
}

afterEach(cleanup);

describe('ScoreInputRow', () => {
  it('selects the guide dropdown option when the typed score matches it', () => {
    render(<Harness />);
    const input = screen.getByLabelText('กรอกคะแนนเอง คุณภาพงาน');
    fireEvent.change(input, { target: { value: '10' } });

    expect(screen.getByRole('combobox')).toHaveTextContent('ดีมาก');
    expect(screen.queryByText('กำหนดเอง')).not.toBeInTheDocument();
  });

  it('shows the custom badge when the typed score is not in the guide', () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText('กรอกคะแนนเอง คุณภาพงาน'), {
      target: { value: '7' },
    });

    expect(screen.getByText('กำหนดเอง')).toBeInTheDocument();
    expect(screen.getByText(/ระบบจะบันทึกคะแนนตามที่กรอก/)).toBeInTheDocument();
  });

  it('hides the custom badge and save message when the score has an error', () => {
    render(<Harness scoreError="คะแนนต้องไม่เกิน 10 คะแนน" />);
    fireEvent.change(screen.getByLabelText('กรอกคะแนนเอง คุณภาพงาน'), {
      target: { value: '11' },
    });

    expect(screen.getByText('คะแนนต้องไม่เกิน 10 คะแนน')).toBeInTheDocument();
    expect(screen.queryByText('กำหนดเอง')).not.toBeInTheDocument();
    expect(screen.queryByText(/ระบบจะบันทึกคะแนนตามที่กรอก/)).not.toBeInTheDocument();
  });

  it('shows only the custom badge without save message in read-only mode', () => {
    render(<Harness readOnly initialScore="7" />);

    expect(screen.getByLabelText('กรอกคะแนนเอง คุณภาพงาน')).toBeDisabled();
    expect(screen.getByText('กำหนดเอง')).toBeInTheDocument();
    expect(screen.queryByText(/ระบบจะบันทึกคะแนนตามที่กรอก/)).not.toBeInTheDocument();
  });

  it('shows only the score input when the sub-criterion has no guide', () => {
    render(<Harness item={makeItem({ options: [] })} />);

    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByLabelText('กรอกคะแนนเอง คุณภาพงาน')).toBeInTheDocument();
  });
});
