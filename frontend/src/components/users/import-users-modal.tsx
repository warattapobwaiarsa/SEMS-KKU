'use client';

import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  CustomSelect,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  type SelectOption,
} from '@/components/ui';
import { ApiError } from '@/lib/api-client';
import {
  confirmUserImport,
  downloadUserImportTemplate,
  previewUserExcel,
} from '@/services/users.service';
import type { UserImportPreviewResponse, UserRole } from '@/types/users';

export interface ImportUsersModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (importedCount: number) => void;
}

const ROLE_OPTIONS: SelectOption<UserRole>[] = [
  { value: 'EVALUATOR', label: 'ผู้ประเมิน (EVALUATOR)' },
  { value: 'ADMIN', label: 'ผู้ดูแลระบบ (ADMIN)' },
];

export function ImportUsersModal({
  isOpen,
  onClose,
  onSuccess,
}: ImportUsersModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [defaultRole, setDefaultRole] = useState<UserRole>('EVALUATOR');
  const [preview, setPreview] = useState<UserImportPreviewResponse | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetState = () => {
    setPreview(null);
    setError(null);
    setDefaultRole('EVALUATOR');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleClose = () => {
    if (loadingPreview || confirming) return;
    resetState();
    onClose();
  };

  const handleFile = async (file: File) => {
    setError(null);
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setError('กรุณาอัปโหลดไฟล์นามสกุล .xlsx เท่านั้น');
      return;
    }

    setLoadingPreview(true);
    try {
      const data = await previewUserExcel(file);
      setPreview(data);
    } catch (err) {
      setPreview(null);
      setError(
        err instanceof ApiError
          ? err.message
          : 'ไม่สามารถตรวจสอบไฟล์ Excel ได้ กรุณาตรวจสอบรูปแบบหัวตาราง',
      );
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleConfirm = async () => {
    if (!preview || preview.summary.validRows === 0) return;
    setError(null);
    setConfirming(true);
    try {
      const res = await confirmUserImport({
        previewToken: preview.previewToken,
        defaultRole,
      });
      resetState();
      onSuccess(res.importedCount);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'เกิดข้อผิดพลาดในการนำเข้าผู้ใช้งาน',
      );
    } finally {
      setConfirming(false);
    }
  };

  const handleDownloadTemplate = async () => {
    setError(null);
    try {
      await downloadUserImportTemplate();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'ไม่สามารถดาวน์โหลดไฟล์ตัวอย่างได้',
      );
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} size="xl">
      <ModalHeader
        title="นำเข้าผู้ใช้งานจากไฟล์ Excel"
        subtitle="รองรับไฟล์ .xlsx ที่มีคอลัมน์: 1. ชื่อ-นามสกุล, 2. Email, 3. Password (อย่างน้อย 8 ตัวอักษร)"
        onClose={handleClose}
      />
      <ModalBody className="space-y-4">
        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-border/80">
          <div className="flex items-center gap-2 text-sm text-foreground">
            <FileSpreadsheet className="w-4 h-4 text-primary shrink-0" />
            <span>บทบาทสำหรับบัญชีที่นำเข้า:</span>
          </div>
          <div className="flex items-center gap-2">
            <CustomSelect
              value={defaultRole}
              onChange={setDefaultRole}
              options={ROLE_OPTIONS}
              width="w-56"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<Download className="w-3.5 h-3.5" />}
              onClick={handleDownloadTemplate}
            >
              ไฟล์ตัวอย่าง
            </Button>
          </div>
        </div>

        {/* Drag & Drop Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) void handleFile(dropped);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-colors ${
            isDragging
              ? 'border-primary bg-primary/5'
              : 'border-border hover:border-primary/60 hover:bg-slate-50/60'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx"
            className="hidden"
            onChange={(e) => {
              const selected = e.target.files?.[0];
              if (selected) void handleFile(selected);
            }}
          />
          <Upload className="w-7 h-7 mx-auto mb-2 text-primary" />
          <p className="text-sm font-semibold text-foreground">
            {loadingPreview
              ? 'กำลังอ่านและตรวจสอบข้อมูลจากไฟล์ Excel...'
              : 'คลิกเพื่อเลือกไฟล์ หรือลากไฟล์ .xlsx มาวางที่นี่'}
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            ขนาดไฟล์สูงสุด 5 MB · สูงสุด 500 รายการต่อไฟล์
          </p>
        </div>

        {/* Preview Table */}
        {preview && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-foreground">
                ไฟล์: {preview.fileName}
              </span>
              <div className="flex items-center gap-2">
                <Badge variant="secondary">
                  ทั้งหมด {preview.summary.totalRows} แถว
                </Badge>
                <Badge variant="success">
                  ถูกต้อง {preview.summary.validRows} แถว
                </Badge>
                {preview.summary.invalidRows > 0 && (
                  <Badge variant="destructive">
                    ผิดพลาด {preview.summary.invalidRows} แถว
                  </Badge>
                )}
              </div>
            </div>

            <div className="max-h-64 overflow-y-auto border border-border rounded-xl">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-16">แถว</TableHead>
                    <TableHead>ชื่อ-นามสกุล</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Password</TableHead>
                    <TableHead>ผลการตรวจ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {preview.rows.map((row) => (
                    <TableRow key={row.rowNumber}>
                      <TableCell className="font-mono text-xs">
                        {row.rowNumber}
                      </TableCell>
                      <TableCell>{row.name || '-'}</TableCell>
                      <TableCell>{row.email || '-'}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {row.passwordLength > 0
                          ? `•••••• (${row.passwordLength} ตัว)`
                          : '-'}
                      </TableCell>
                      <TableCell>
                        {row.isValid ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            พร้อมนำเข้า
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-red-600">
                            <XCircle className="w-3.5 h-3.5 shrink-0" />
                            {row.errors.join(', ')}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

      </ModalBody>

      <ModalFooter>
        <Button type="button" variant="outline" onClick={handleClose}>
          ยกเลิก
        </Button>
        <Button
          type="button"
          variant="primary"
          disabled={!preview || preview.summary.validRows === 0}
          isLoading={confirming}
          onClick={handleConfirm}
        >
          ยืนยันนำเข้า ({preview?.summary.validRows ?? 0} รายการ)
        </Button>
      </ModalFooter>
    </Modal>
  );
}
