import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { RoundEvaluatorsPanel } from './round-evaluators-panel';
import * as usersService from '@/services/users.service';

vi.mock('@/services/rounds.service', () => ({
  assignRoundEvaluators: vi.fn(),
}));

vi.mock('@/services/users.service', () => ({
  fetchUsers: vi.fn(),
}));

const assignedEvaluators = [
  {
    id: 2,
    name: 'ผู้ประเมิน ก',
    email: 'evaluator.a@kku.ac.th',
    isActive: true,
  },
];

describe('RoundEvaluatorsPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(usersService.fetchUsers).mockResolvedValue({
      success: true,
      statusCode: 200,
      data: [],
      meta: {
        total: 0,
        page: 1,
        limit: 200,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    } as unknown as Awaited<ReturnType<typeof usersService.fetchUsers>>);
  });

  it('ล็อกรายชื่อแบบอ่านอย่างเดียวเมื่อรอบเปิดประเมิน (ไม่มีปุ่มบันทึกและกากบาท)', async () => {
    render(
      <RoundEvaluatorsPanel
        roundId={1}
        evaluators={assignedEvaluators}
        readOnly
      />,
    );

    expect(await screen.findByText('ผู้ประเมิน ก')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'บันทึกผู้ประเมิน' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'นำ ผู้ประเมิน ก ออก' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/รายชื่อผู้ประเมินถูกล็อกระหว่างที่รอบเปิดประเมิน/),
    ).toBeInTheDocument();
  });

  it('แจ้ง onDirtyChange(true) เมื่อลบชื่อผู้ประเมินออกแต่ยังไม่บันทึก', async () => {
    const onDirtyChange = vi.fn();

    render(
      <RoundEvaluatorsPanel
        roundId={1}
        evaluators={assignedEvaluators}
        onDirtyChange={onDirtyChange}
      />,
    );

    const removeButton = await screen.findByRole('button', {
      name: 'นำ ผู้ประเมิน ก ออก',
    });
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);

    fireEvent.click(removeButton);

    await waitFor(() => {
      expect(onDirtyChange).toHaveBeenLastCalledWith(true);
    });
  });
});
