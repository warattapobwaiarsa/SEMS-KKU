import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createUser } from "@/services/users.service";
import type { UserItem } from "@/types/users";
import { CreateUserModal } from "./create-user-modal";

vi.mock("@/services/users.service", () => ({
  createUser: vi.fn(),
}));

describe("CreateUserModal", () => {
  it("submits the normalized form values and notifies the parent", async () => {
    const onClose = vi.fn();
    const onSuccess = vi.fn();
    vi.mocked(createUser).mockResolvedValue({
      id: 1,
      email: "user@kku.ac.th",
      name: "Test User",
      role: "EVALUATOR",
      isActive: true,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    } satisfies UserItem);
    render(<CreateUserModal isOpen onClose={onClose} onSuccess={onSuccess} />);

    fireEvent.change(screen.getByPlaceholderText("เช่น ผศ.ดร. สมชาย ใจดี"), {
      target: { value: "  Test User  " },
    });
    fireEvent.change(screen.getByPlaceholderText("somchai@kku.ac.th"), {
      target: { value: "user@kku.ac.th" },
    });
    fireEvent.change(screen.getByPlaceholderText("อย่างน้อย 8 ตัวอักษร"), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "บันทึกผู้ใช้งาน" }));

    await waitFor(() => {
      expect(createUser).toHaveBeenCalledWith({
        name: "Test User",
        email: "user@kku.ac.th",
        password: "password123",
        role: "EVALUATOR",
      });
    });
    expect(onSuccess).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("does not expose account expiry fields", () => {
    render(<CreateUserModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} />);

    expect(screen.queryByText(/หมดอายุ/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/expires/i)).not.toBeInTheDocument();
  });
});
