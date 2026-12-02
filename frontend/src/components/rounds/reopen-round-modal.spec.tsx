import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ReopenRoundModal } from './reopen-round-modal';
import * as roundsService from '@/services/rounds.service';

vi.mock('@/services/rounds.service', () => ({
  reopenRound: vi.fn(),
}));

const defaultProps = {
  isOpen: true,
  roundId: 7,
  roundName: 'ทุนเรียนดี ประจำปี 2569',
  onClose: vi.fn(),
  onSuccess: vi.fn(),
};

describe('ReopenRoundModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the Thai warning and disables confirmation until a reason is entered', () => {
    render(<ReopenRoundModal {...defaultProps} />);

    expect(
      screen.getByText('ยืนยันการเปิดรอบอีกครั้ง'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('การเปิดรอบอีกครั้งจะไม่ลบข้อมูลเดิมของรอบทุน'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/ผลประเมินที่ส่งแล้ว \(Submitted\) จะคงสถานะเดิม/),
    ).toBeInTheDocument();
    expect(screen.getByText('ทุนเรียนดี ประจำปี 2569')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'ยืนยันเปิดรอบอีกครั้ง' }),
    ).toBeDisabled();
  });

  it('requires a non-empty reason and does not call the API for spaces', () => {
    render(<ReopenRoundModal {...defaultProps} />);

    fireEvent.change(screen.getByLabelText(/เหตุผลในการเปิดรอบอีกครั้ง/), {
      target: { value: '   ' },
    });

    const confirmButton = screen.getByRole('button', {
      name: 'ยืนยันเปิดรอบอีกครั้ง',
    });
    expect(confirmButton).toBeDisabled();

    fireEvent.click(confirmButton);
    expect(roundsService.reopenRound).not.toHaveBeenCalled();
  });

  it('sends the trimmed reason and calls success/close callbacks', async () => {
    vi.mocked(roundsService.reopenRound).mockResolvedValue({
      success: true,
      statusCode: 200,
      data: {} as never,
    });

    const onClose = vi.fn();
    const onSuccess = vi.fn();
    render(
      <ReopenRoundModal
        {...defaultProps}
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );

    fireEvent.change(screen.getByLabelText(/เหตุผลในการเปิดรอบอีกครั้ง/), {
      target: { value: '  เปิดรอบเพิ่มเติม  ' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'ยืนยันเปิดรอบอีกครั้ง' }),
    );

    await waitFor(() => {
      expect(roundsService.reopenRound).toHaveBeenCalledWith(7, {
        reason: 'เปิดรอบเพิ่มเติม',
      });
    });
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('displays the backend error and keeps the modal open', async () => {
    vi.mocked(roundsService.reopenRound).mockRejectedValue(
      new Error('ผลการจัดสรรทุนถูกยืนยันผลแล้ว จึงไม่สามารถเปิดรอบอีกครั้งได้'),
    );

    const onClose = vi.fn();
    render(<ReopenRoundModal {...defaultProps} onClose={onClose} />);

    fireEvent.change(screen.getByLabelText(/เหตุผลในการเปิดรอบอีกครั้ง/), {
      target: { value: 'เปิดรอบเพิ่มเติม' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'ยืนยันเปิดรอบอีกครั้ง' }),
    );

    expect(
      await screen.findByText(
        'ผลการจัดสรรทุนถูกยืนยันผลแล้ว จึงไม่สามารถเปิดรอบอีกครั้งได้',
      ),
    ).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('resets the reason field after a successful reopen when reopened again', async () => {
    vi.mocked(roundsService.reopenRound).mockResolvedValue({
      success: true,
      statusCode: 200,
      data: {} as never,
    });

    const { rerender } = render(<ReopenRoundModal {...defaultProps} isOpen />);

    const textarea = screen.getByLabelText(/เหตุผลในการเปิดรอบอีกครั้ง/);
    fireEvent.change(textarea, { target: { value: 'เปิดรอบเพิ่มเติม' } });
    fireEvent.click(
      screen.getByRole('button', { name: 'ยืนยันเปิดรอบอีกครั้ง' }),
    );

    await waitFor(() => {
      expect(roundsService.reopenRound).toHaveBeenCalledTimes(1);
    });

    rerender(<ReopenRoundModal {...defaultProps} isOpen={false} />);
    rerender(<ReopenRoundModal {...defaultProps} isOpen />);

    expect(
      screen.getByLabelText(/เหตุผลในการเปิดรอบอีกครั้ง/),
    ).toHaveValue('');
    expect(
      screen.getByRole('button', { name: 'ยืนยันเปิดรอบอีกครั้ง' }),
    ).toBeDisabled();
  });
});
