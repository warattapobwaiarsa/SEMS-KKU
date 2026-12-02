import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  AmountOptionsEditor,
  validateAmountOptions,
} from './amount-options-editor';

describe('validateAmountOptions', () => {
  it('requires at least 1 option', () => {
    expect(validateAmountOptions([])).toContain('อย่างน้อย 1 รายการ');
  });

  it('rejects empty or non-positive amounts', () => {
    expect(validateAmountOptions([{ amount: '' }])).toContain('กรุณาระบุจำนวนเงินทุน');
    expect(validateAmountOptions([{ amount: 0 }])).toContain('มากกว่า 0');
    expect(validateAmountOptions([{ amount: -100 }])).toContain('มากกว่า 0');
  });

  it('rejects duplicate amounts', () => {
    expect(validateAmountOptions([{ amount: 5000 }, { amount: 5000 }])).toContain(
      'ซ้ำกัน',
    );
  });

  it('returns null when all options are valid and unique', () => {
    expect(
      validateAmountOptions([{ amount: 5000 }, { amount: 10000 }, { amount: 15000 }]),
    ).toBeNull();
  });
});

describe('AmountOptionsEditor', () => {
  it('calls onChange when adding and editing an amount option', () => {
    const onChange = vi.fn();
    render(
      <AmountOptionsEditor options={[{ amount: 5000 }]} onChange={onChange} />,
    );

    fireEvent.click(screen.getByRole('button', { name: /เพิ่มจำนวนเงิน/i }));
    expect(onChange).toHaveBeenCalledWith([{ amount: 5000 }, { amount: '' }]);

    const input = screen.getByLabelText('ตัวเลือกจำนวนเงินที่ 1');
    fireEvent.change(input, { target: { value: '12000' } });
    expect(onChange).toHaveBeenCalledWith([{ amount: 12000 }]);
  });

  it('shows warning alert when options list is empty', () => {
    render(<AmountOptionsEditor options={[]} onChange={vi.fn()} />);
    expect(screen.getByText(/ยังไม่ได้กำหนดตัวเลือกจำนวนเงินทุน/)).toBeInTheDocument();
  });
});
