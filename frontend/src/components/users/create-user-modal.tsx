'use client';

import React, { useState } from 'react';
import {
  Alert,
  Button,
  CustomSelect,
  Input,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  type SelectOption,
} from '@/components/ui';
import { ApiError } from '@/lib/api-client';
import { createUser } from '@/services/users.service';
import type { UserRole } from '@/types/users';

export interface CreateUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const ROLE_OPTIONS: SelectOption<UserRole>[] = [
  { value: 'EVALUATOR', label: 'ผู้ประเมิน (EVALUATOR)' },
  { value: 'ADMIN', label: 'ผู้ดูแลระบบ (ADMIN)' },
];

export function CreateUserModal({
  isOpen,
  onClose,
  onSuccess,
}: CreateUserModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('EVALUATOR');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetForm = () => {
    setName('');
    setEmail('');
    setRole('EVALUATOR');
    setError(null);
  };

  const handleClose = () => {
    if (submitting) return;
    resetForm();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim() || !email.trim()) {
      setError('กรุณากรอกชื่อ-นามสกุลและอีเมล');
      return;
    }

    setSubmitting(true);
    try {
      await createUser({
        name: name.trim(),
        email: email.trim(),
        role,
      });
      resetForm();
      onSuccess();
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'ไม่สามารถสร้างผู้ใช้งานได้ กรุณาลองใหม่อีกครั้ง',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} size="md">
      <ModalHeader
        title="เพิ่มผู้ใช้งานใหม่"
        subtitle="กำหนดข้อมูลบัญชีผู้ดูแลระบบหรือผู้ประเมิน"
        onClose={handleClose}
      />
      <form onSubmit={handleSubmit}>
        <ModalBody className="space-y-4">
          {error && <Alert variant="destructive">{error}</Alert>}

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-foreground">
              ชื่อ-นามสกุล <span className="text-red-500">*</span>
            </label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="เช่น ผศ.ดร. สมชาย ใจดี"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-foreground">
              อีเมล <span className="text-red-500">*</span>
            </label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="somchai@kku.ac.th"
              required
            />
            <p className="text-xs text-muted-foreground">
              ต้องเป็นอีเมลบัญชี KKU ของผู้ใช้ (@kku.ac.th หรือ @kkumail.com)
              ผู้ใช้จะเข้าสู่ระบบผ่าน KKU Single Sign-On โดยไม่ต้องตั้งรหัสผ่าน
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-foreground">
              บทบาท <span className="text-red-500">*</span>
            </label>
            <CustomSelect
              value={role}
              onChange={setRole}
              options={ROLE_OPTIONS}
            />
          </div>
        </ModalBody>

        <ModalFooter>
          <Button type="button" variant="outline" onClick={handleClose}>
            ยกเลิก
          </Button>
          <Button type="submit" variant="primary" isLoading={submitting}>
            บันทึกผู้ใช้งาน
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
