import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ImportUsersModal } from './import-users-modal';
import * as usersService from '@/services/users.service';

vi.mock('@/services/users.service', () => ({
  previewUserExcel: vi.fn(),
  confirmUserImport: vi.fn(),
  downloadUserImportTemplate: vi.fn(),
}));

const previewResponse = {
  previewToken: 'preview-token-123',
  fileName: 'users.xlsx',
  summary: { totalRows: 1, validRows: 1, invalidRows: 0 },
  rows: [
    {
      rowNumber: 2,
      name: 'ผู้ประเมิน ทดสอบ',
      email: 'evaluator.test@kku.ac.th',
      passwordLength: 8,
      isValid: true,
      errors: [],
    },
  ],
};

describe('ImportUsersModal — Excel import เฉพาะ EVALUATOR', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('ไม่มี dropdown เลือกบทบาท และแจ้งว่าบัญชีที่นำเข้าจะเป็น EVALUATOR', () => {
    render(
      <ImportUsersModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} />,
    );

    expect(screen.queryByText('ผู้ดูแลระบบ (ADMIN)')).not.toBeInTheDocument();
    expect(
      screen.getByText('ผู้ประเมิน (EVALUATOR)', { exact: false }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/หากต้องการเพิ่มผู้ดูแลระบบ/),
    ).toBeInTheDocument();
  });

  it('ส่งเฉพาะ previewToken ตอนยืนยันนำเข้า (ไม่ส่ง defaultRole)', async () => {
    vi.mocked(usersService.previewUserExcel).mockResolvedValue(previewResponse);
    vi.mocked(usersService.confirmUserImport).mockResolvedValue({
      importedCount: 1,
      users: [],
    });

    const onSuccess = vi.fn();
    const onClose = vi.fn();
    render(<ImportUsersModal isOpen onClose={onClose} onSuccess={onSuccess} />);

    const fileInput = document.querySelector<HTMLInputElement>(
      'input[type="file"]',
    );
    expect(fileInput).not.toBeNull();

    const file = new File(['dummy'], 'users.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    fireEvent.change(fileInput as HTMLInputElement, {
      target: { files: [file] },
    });

    const confirmButton = await screen.findByRole('button', {
      name: /ยืนยันนำเข้า/,
    });
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(usersService.confirmUserImport).toHaveBeenCalledWith({
        previewToken: 'preview-token-123',
      });
    });
    expect(onSuccess).toHaveBeenCalledWith(1);
    expect(onClose).toHaveBeenCalled();
  });
});
