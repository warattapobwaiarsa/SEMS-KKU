import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MultiSelect } from './multi-select';

describe('MultiSelect', () => {
  const options = [
    { value: 1, label: 'ศ.ดร. สุรชัย ใจมั่น', sublabel: 'evaluator1@kku.ac.th' },
    { value: 2, label: 'ผศ.ดร. วิภาดา เกียรติสกุล', sublabel: 'evaluator2@kku.ac.th' },
    { value: 3, label: 'รศ.ดร. นพดล เจริญพร', sublabel: 'evaluator3@kku.ac.th' },
  ];

  it('renders selected chips and allows toggling options via search', () => {
    const onChange = vi.fn();
    render(
      <MultiSelect
        values={[1]}
        onChange={onChange}
        options={options}
        placeholder="เลือกผู้ประเมิน..."
      />,
    );

    expect(screen.getByText('เลือกแล้ว 1 รายการ')).toBeInTheDocument();
    expect(screen.getByText('ศ.ดร. สุรชัย ใจมั่น')).toBeInTheDocument();

    fireEvent.click(screen.getByText('เลือกแล้ว 1 รายการ'));
    const searchInput = screen.getByPlaceholderText('ค้นหารายการ...');
    fireEvent.change(searchInput, { target: { value: 'วิภาดา' } });

    fireEvent.click(screen.getByText('ผศ.ดร. วิภาดา เกียรติสกุล'));
    expect(onChange).toHaveBeenCalledWith([1, 2]);
  });

  it('removes a selected item when clicking chip remove button', () => {
    const onChange = vi.fn();
    render(
      <MultiSelect
        values={[1, 2]}
        onChange={onChange}
        options={options}
      />,
    );

    fireEvent.click(screen.getByLabelText('นำ ศ.ดร. สุรชัย ใจมั่น ออก'));
    expect(onChange).toHaveBeenCalledWith([2]);
  });
});
