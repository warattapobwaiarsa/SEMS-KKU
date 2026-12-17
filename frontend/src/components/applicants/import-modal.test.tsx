import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import {
  confirmImportApplicants,
  uploadAndPreviewExcel,
} from "@/services/applicants.service";
import type { ExcelPreviewResponse } from "@/types/applicants";
import { ImportApplicantModal } from "./import-modal";

vi.mock("@/services/applicants.service", () => ({
  cancelImportPreview: vi.fn(),
  confirmImportApplicants: vi.fn(),
  uploadAndPreviewExcel: vi.fn(),
}));

afterEach(() => {
  cleanup();
});

function ImportModalHarness({ onSuccess }: { onSuccess: () => void }) {
  const [isOpen, setIsOpen] = useState(true);

  return (
    <>
      {!isOpen && (
        <button type="button" onClick={() => setIsOpen(true)}>
          เปิดนำเข้าผู้สมัคร
        </button>
      )}
      <ImportApplicantModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        onSuccess={onSuccess}
        roundId={1}
        roundName="Test round"
      />
    </>
  );
}

describe("ImportApplicantModal", () => {
  it("shows duplicate rows and opens the invalid rows tab after preview", async () => {
    vi.mocked(uploadAndPreviewExcel).mockResolvedValue({
      previewToken: "preview-token",
      fileName: "applicants.xlsx",
      totalRows: 2,
      validRows: 1,
      invalidRows: 1,
      duplicateRows: 1,
      expiresAt: "2026-12-17T00:00:00.000Z",
      rows: [
        {
          rowNumber: 2,
          studentCode: "66000001",
          titlePrefix: "นาย",
          firstName: "UniqueValid",
          lastName: "Student",
          faculty: "Engineering",
          major: "Computer",
          studyYear: 1,
          gpa: 3.5,
          maskedCitizenId: "xxxx-xxxx-0123",
          isValid: true,
          errors: [],
        },
        {
          rowNumber: 3,
          studentCode: "66000001",
          titlePrefix: "นาย",
          firstName: "Duplicate",
          lastName: "Student",
          faculty: "Engineering",
          major: "Computer",
          studyYear: 1,
          gpa: 3.5,
          maskedCitizenId: "xxxx-xxxx-0123",
          isValid: false,
          errors: ["รหัสนักศึกษา 66000001 ซ้ำกันภายในไฟล์เดียวกัน (BR-IMP-04)"],
        },
      ],
    } satisfies ExcelPreviewResponse);

    render(
      <ImportApplicantModal
        isOpen
        onClose={vi.fn()}
        onSuccess={vi.fn()}
        roundId={1}
        roundName="Test round"
      />,
    );

    const fileInput = screen
      .getByRole("dialog")
      .querySelector<HTMLInputElement>('input[type="file"]');
    if (!fileInput) {
      throw new Error("Expected the Excel file input to be rendered");
    }

    fireEvent.change(fileInput, {
      target: {
        files: [new File(["excel data"], "applicants.xlsx")],
      },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "อัปโหลดและตรวจสอบข้อมูล" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "พบแถวที่มีรหัสนักศึกษาซ้ำ 1 แถว",
    );
    expect(
      await screen.findByText("รหัสนักศึกษา 66000001 ซ้ำกันภายในไฟล์เดียวกัน"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/BR-IMP-/)).not.toBeInTheDocument();
    expect(screen.queryByText(/UniqueValid/)).not.toBeInTheDocument();
    expect(uploadAndPreviewExcel).toHaveBeenCalledOnce();

    const confirmButton = screen.getByRole("button", {
      name: "ยืนยันนำเข้า (1 รายการ)",
    });
    expect(confirmButton).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox"));
    expect(confirmButton).toBeEnabled();

    vi.mocked(confirmImportApplicants).mockRejectedValue(
      new Error("Import request failed"),
    );
    fireEvent.click(confirmButton);

    expect(
      await screen.findByText("Import request failed"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("นำเข้าข้อมูลผู้สมัครสำเร็จเรียบร้อย"),
    ).not.toBeInTheDocument();
    expect(confirmImportApplicants).toHaveBeenCalledWith(1, {
      previewToken: "preview-token",
      acknowledgedInvalidRows: true,
      importMode: "APPEND",
    });
  });

  it("closes after successful import and resets before the next import", async () => {
    const onSuccess = vi.fn();
    vi.mocked(uploadAndPreviewExcel).mockResolvedValue({
      previewToken: "success-preview-token",
      fileName: "applicants.xlsx",
      totalRows: 1,
      validRows: 1,
      invalidRows: 0,
      duplicateRows: 0,
      expiresAt: "2026-12-17T00:00:00.000Z",
      rows: [
        {
          rowNumber: 2,
          studentCode: "66000002",
          titlePrefix: "นาย",
          firstName: "Valid",
          lastName: "Student",
          faculty: "Engineering",
          major: "Computer",
          studyYear: 1,
          gpa: 3.5,
          maskedCitizenId: "xxxx-xxxx-0123",
          isValid: true,
          errors: [],
        },
      ],
    } satisfies ExcelPreviewResponse);
    vi.mocked(confirmImportApplicants).mockResolvedValue({
      importBatchId: 1,
      importedCount: 1,
      skippedCount: 0,
    });

    render(<ImportModalHarness onSuccess={onSuccess} />);

    const fileInput = screen
      .getByRole("dialog")
      .querySelector<HTMLInputElement>('input[type="file"]');
    if (!fileInput) {
      throw new Error("Expected the Excel file input to be rendered");
    }

    fireEvent.change(fileInput, {
      target: {
        files: [new File(["excel data"], "applicants.xlsx")],
      },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "อัปโหลดและตรวจสอบข้อมูล" }),
    );

    expect(
      await screen.findByRole("button", { name: "ยืนยันนำเข้า (1 รายการ)" }),
    ).toBeEnabled();
    fireEvent.click(
      screen.getByRole("button", { name: "ยืนยันนำเข้า (1 รายการ)" }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(onSuccess).toHaveBeenCalledOnce();
    expect(screen.queryByText("นำเข้าสำเร็จ")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "เปิดนำเข้าผู้สมัคร" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(
      screen.getByText("คลิกเพื่อเลือกไฟล์ หรือลากไฟล์มาวางที่นี่"),
    ).toBeInTheDocument();
  });
});
