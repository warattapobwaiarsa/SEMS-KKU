'use client';

import React, { useState, useRef, useMemo } from 'react';
import { 
  Upload, 
  FileSpreadsheet, 
  AlertCircle, 
  CheckCircle2, 
  Loader2, 
  ArrowLeft,
  Info,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { Modal, ModalHeader, ModalBody, ModalFooter } from '@/components/ui';
import { ImportReviewSummary } from './import-review-summary';
import { ImportInvalidRows } from './import-invalid-rows';
import { stripImportRuleCodes } from '@/lib/import-error-message';
import { 
  uploadAndPreviewExcel, 
  confirmImportApplicants, 
  cancelImportPreview 
} from '@/services/applicants.service';
import { ExcelPreviewResponse } from '@/types/applicants';

interface ImportApplicantModalProps {
  roundId: number;
  roundName: string;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function ImportApplicantModal({
  roundId,
  roundName,
  isOpen,
  onClose,
  onSuccess,
}: ImportApplicantModalProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [previewData, setPreviewData] = useState<ExcelPreviewResponse | null>(null);
  const [activeTab, setActiveTab] = useState<'valid' | 'invalid'>('valid');
  const [importMode, setImportMode] = useState<'APPEND' | 'OVERWRITE'>('APPEND');
  const [acknowledged, setAcknowledged] = useState(false);
  const [importing, setImporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [tablePage, setTablePage] = useState(1);
  const PAGE_SIZE = 20;

  const validRows = useMemo(() => previewData?.rows.filter((r) => r.isValid) || [], [previewData]);
  const invalidRows = useMemo(() => previewData?.rows.filter((r) => !r.isValid) || [], [previewData]);

  const currentList = activeTab === 'valid' ? validRows : invalidRows;
  const totalPages = Math.ceil(currentList.length / PAGE_SIZE) || 1;
  const paginatedRows = useMemo(() => {
    const start = (tablePage - 1) * PAGE_SIZE;
    return currentList.slice(start, start + PAGE_SIZE);
  }, [currentList, tablePage]);

  const currentStep = previewData ? 2 : 1;

  const resetImportState = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setSelectedFile(null);
    setPreviewData(null);
    setActiveTab('valid');
    setImportMode('APPEND');
    setAcknowledged(false);
    setErrorMessage(null);
    setTablePage(1);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (!file.name.toLowerCase().endsWith('.xlsx')) {
        setErrorMessage('กรุณาเลือกไฟล์ที่มีนามสกุล .xlsx เท่านั้น');
        return;
      }
      if (file.size > 50 * 1024 * 1024) {
        setErrorMessage('ขนาดไฟล์ต้องไม่เกิน 50 MB');
        return;
      }
      setSelectedFile(file);
      setErrorMessage(null);
    }
  };

  const handleUploadAndPreview = async () => {
    if (!selectedFile) return;
    try {
      setUploading(true);
      setErrorMessage(null);
      const res = await uploadAndPreviewExcel(roundId, selectedFile);
      setPreviewData(res);
      setActiveTab(res.invalidRows > 0 ? 'invalid' : 'valid');
      setTablePage(1);
    } catch (err: unknown) {
      if (err instanceof Error) {
        setErrorMessage(stripImportRuleCodes(err.message));
      } else {
        setErrorMessage('เกิดข้อผิดพลาดในการตรวจสอบไฟล์ Excel');
      }
    } finally {
      setUploading(false);
    }
  };

  const handleCancelPreview = async () => {
    const previewToken = previewData?.previewToken;
    resetImportState();

    if (previewToken) {
      try {
        await cancelImportPreview(roundId, previewToken);
      } catch {
        // Silently ignore cancel errors
      }
    }
  };

  const handleConfirmImport = async () => {
    if (!previewData) return;
    if (previewData.invalidRows > 0 && !acknowledged) {
      setErrorMessage('กรุณากดรับทราบข้อมูลที่ไม่ผ่านเกณฑ์ก่อนยืนยันนำเข้า');
      return;
    }
    try {
      setImporting(true);
      setErrorMessage(null);
      await confirmImportApplicants(roundId, {
        previewToken: previewData.previewToken,
        acknowledgedInvalidRows: acknowledged,
        importMode,
      });
      resetImportState();
      onSuccess();
      onClose();
    } catch (err: unknown) {
      if (err instanceof Error) {
        setErrorMessage(stripImportRuleCodes(err.message));
      } else {
        setErrorMessage('เกิดข้อผิดพลาดในการบันทึกข้อมูลนำเข้า');
      }
    } finally {
      setImporting(false);
    }
  };

  const handleModalClose = () => {
    if (uploading || importing) return;

    if (previewData) {
      void handleCancelPreview();
    } else {
      resetImportState();
    }
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleModalClose}
      size="2xl"
      preventCloseOnBackdrop={uploading || importing}
    >
      <ModalHeader
        title="นำเข้าข้อมูลผู้สมัคร (Excel Import)"
        subtitle={
          <span>
            รอบทุน: <strong className="text-foreground">{roundName}</strong>
          </span>
        }
        icon={FileSpreadsheet}
        onClose={handleModalClose}
      >
        {/* Stepper Progress Bar */}
        <div className="flex items-center gap-2 pt-1 text-xs font-medium">
          <div className={`flex items-center gap-1.5 px-3 py-1 rounded-lg transition-colors ${
            currentStep === 1 
              ? 'bg-primary text-primary-foreground font-bold shadow-2xs' 
              : currentStep > 1 
              ? 'bg-muted text-foreground' 
              : 'text-muted-foreground'
          }`} aria-current={currentStep === 1 ? 'step' : undefined}>
            <span className="w-4 h-4 rounded-full bg-background/30 text-center text-xs leading-4 font-bold inline-block">1</span>
            <span>อัปโหลดไฟล์</span>
          </div>

          <div className="h-px w-6 bg-border" />

          <div className={`flex items-center gap-1.5 px-3 py-1 rounded-lg transition-colors ${
            currentStep === 2 
              ? 'bg-primary text-primary-foreground font-bold shadow-2xs' 
              : 'text-muted-foreground'
          }`} aria-current={currentStep === 2 ? 'step' : undefined}>
            <span className="w-4 h-4 rounded-full bg-background/30 text-center text-xs leading-4 font-bold inline-block">2</span>
            <span>ตรวจสอบและพรีวิว</span>
          </div>
        </div>
      </ModalHeader>

      <ModalBody>
        {errorMessage && (
          <div
            role="alert"
            className="p-4 bg-destructive/10 border border-destructive/20 rounded-xl flex items-start gap-3 text-destructive text-sm animate-in fade-in"
          >
            <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
            <div className="flex-1 font-medium leading-relaxed">{errorMessage}</div>
          </div>
        )}

        {!previewData ? (
          /* Step 1: Upload Zone */
          <div
            key={currentStep}
            className="space-y-5 animate-in fade-in duration-200"
          >
            <div
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all ${
                selectedFile
                  ? 'border-primary bg-primary/5'
                  : 'border-border/80 hover:border-primary/60 hover:bg-muted/20 bg-muted/10'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx"
                className="hidden"
                onChange={handleFileChange}
              />
              <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto mb-3 border border-primary/20">
                <Upload className="h-6 w-6" />
              </div>
              {selectedFile ? (
                <div className="space-y-1">
                  <p className="text-sm font-bold text-foreground">{selectedFile.name}</p>
                  <p className="text-xs text-muted-foreground font-mono">
                    ขนาดไฟล์: {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB (คลิกเพื่อเปลี่ยนไฟล์)
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-foreground">
                    คลิกเพื่อเลือกไฟล์ หรือลากไฟล์มาวางที่นี่
                  </p>
                  <p className="text-xs text-muted-foreground">
                    รองรับเฉพาะไฟล์ Excel (.xlsx) ขนาดไม่เกิน 50 MB
                  </p>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Step 2: Preview & Validation Results */
          <div
            key={currentStep}
            className="space-y-5 animate-in fade-in duration-200"
          >
            <ImportReviewSummary
              totalRows={previewData.totalRows}
              validRows={previewData.validRows}
              invalidRows={previewData.invalidRows}
              duplicateRows={previewData.duplicateRows}
              acknowledged={acknowledged}
              onAcknowledgedChange={setAcknowledged}
            />

            {/* Tabs Toggle */}
            <div className="flex border-b border-border/80 text-sm">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('valid');
                  setTablePage(1);
                }}
                className={`pb-2.5 px-4 font-semibold transition-colors border-b-2 cursor-pointer ${
                  activeTab === 'valid'
                    ? 'border-primary text-primary'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                รายการที่ผ่านเกณฑ์ ({previewData.validRows})
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('invalid');
                  setTablePage(1);
                }}
                className={`pb-2.5 px-4 font-semibold transition-colors border-b-2 flex items-center gap-1.5 cursor-pointer ${
                  activeTab === 'invalid'
                    ? 'border-rose-600 text-rose-600 dark:border-rose-400 dark:text-rose-400'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                รายการที่มีข้อผิดพลาด ({previewData.invalidRows})
                {previewData.invalidRows > 0 && (
                  <span className="w-2 h-2 rounded-full bg-rose-500 inline-block animate-pulse" />
                )}
              </button>
            </div>

            {/* Preview Table or Error Details List */}
            <div className="border border-border/80 rounded-xl overflow-hidden max-h-64 overflow-y-auto bg-card">
              {activeTab === 'valid' ? (
                previewData.validRows > 0 ? (
                  <table className="w-full text-xs text-left">
                    <thead className="bg-muted/40 text-muted-foreground sticky top-0 border-b border-border/60">
                      <tr>
                        <th className="py-2.5 px-3 w-14 text-center">แถว</th>
                        <th className="py-2.5 px-3 w-32">รหัสนักศึกษา</th>
                        <th className="py-2.5 px-3">ชื่อ - สกุล</th>
                        <th className="py-2.5 px-3">คณะ / สาขาวิชา</th>
                        <th className="py-2.5 px-3 text-center w-16">ชั้นปี</th>
                        <th className="py-2.5 px-3 text-center w-16">GPA</th>
                        <th className="py-2.5 px-3 w-40">เลขบัตร (Masked)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {paginatedRows.map((row) => (
                        <tr key={row.rowNumber} className="hover:bg-muted/20 transition-colors">
                          <td className="py-2 px-3 text-center font-mono text-muted-foreground">
                            {row.rowNumber}
                          </td>
                          <td className="py-2 px-3 font-mono font-bold text-foreground">
                            {row.studentCode}
                          </td>
                          <td className="py-2 px-3 text-foreground font-medium">
                            {row.titlePrefix}{row.firstName} {row.lastName}
                          </td>
                          <td className="py-2 px-3 text-muted-foreground">
                            {row.faculty} ({row.major})
                          </td>
                          <td className="py-2 px-3 text-center font-mono font-semibold text-foreground">
                            {row.studyYear}
                          </td>
                          <td className="py-2 px-3 text-center font-mono font-bold text-foreground">
                            {row.gpa.toFixed(2)}
                          </td>
                          <td className="py-2 px-3 font-mono text-muted-foreground text-xs">
                            {row.maskedCitizenId}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="p-8 text-center text-muted-foreground text-sm">
                    ไม่มีแถวที่ผ่านการตรวจสอบในไฟล์นี้
                  </div>
                )
              ) : (
                previewData.invalidRows > 0 ? (
                  <ImportInvalidRows rows={paginatedRows} />
                ) : (
                  <div className="p-8 text-center text-emerald-600 dark:text-emerald-400 text-sm flex items-center justify-center gap-2 font-semibold">
                    <CheckCircle2 className="h-5 w-5" /> ทุกแถวผ่านการตรวจสอบอย่างสมบูรณ์
                  </div>
                )
              )}
            </div>

            {/* Pagination Controls */}
            {currentList.length > PAGE_SIZE && (
              <div className="flex items-center justify-between text-xs text-muted-foreground px-1 pt-0.5">
                <span>
                  แสดงแถวที่ {(tablePage - 1) * PAGE_SIZE + 1} - {Math.min(tablePage * PAGE_SIZE, currentList.length)} จาก {currentList.length} แถว
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={tablePage === 1}
                    onClick={() => setTablePage((p) => Math.max(1, p - 1))}
                    className="p-1 rounded-lg border border-border/80 bg-background hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-medium font-mono px-1.5">
                    {tablePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={tablePage >= totalPages}
                    onClick={() => setTablePage((p) => Math.min(totalPages, p + 1))}
                    className="p-1 rounded-lg border border-border/80 bg-background hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Import Mode Selection & Replace Warning Area */}
            <div className="space-y-3 pt-1">
              <div className="p-3.5 bg-muted/40 border border-border rounded-xl space-y-2.5">
                <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <Info className="h-4 w-4 text-primary shrink-0" />
                  <span>รูปแบบการนำเข้าข้อมูล (Import Mode)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <label
                    className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer transition ${
                      importMode === 'APPEND'
                        ? 'border-primary bg-primary/10 text-foreground font-medium ring-1 ring-primary/20'
                        : 'border-border/60 text-muted-foreground hover:bg-muted/30'
                    }`}
                  >
                    <input
                      type="radio"
                      name="importMode"
                      value="APPEND"
                      checked={importMode === 'APPEND'}
                      onChange={() => setImportMode('APPEND')}
                      className="mt-0.5 text-primary cursor-pointer"
                    />
                    <div>
                      <div className="font-semibold text-foreground">นำเข้าเพิ่มเติม (Append) - แนะนำ</div>
                      <div className="text-xs text-muted-foreground">
                        เก็บข้อมูลผู้สมัครเดิมในรอบไว้ นำเข้าเฉพาะรายชื่อใหม่ (หากรหัสซ้ำจะอัปเดตข้อมูล)
                      </div>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer transition ${
                      importMode === 'OVERWRITE'
                        ? 'border-rose-500 bg-rose-500/10 text-foreground font-medium ring-1 ring-rose-500/20'
                        : 'border-border/60 text-muted-foreground hover:bg-muted/30'
                    }`}
                  >
                    <input
                      type="radio"
                      name="importMode"
                      value="OVERWRITE"
                      checked={importMode === 'OVERWRITE'}
                      onChange={() => setImportMode('OVERWRITE')}
                      className="mt-0.5 text-rose-600 cursor-pointer"
                    />
                    <div>
                      <div className="font-semibold text-rose-700 dark:text-rose-400">เขียนทับทั้งหมด (Overwrite)</div>
                      <div className="text-xs text-muted-foreground">
                        ลบรายชื่อผู้สมัครเดิมทั้งหมดในรอบนี้ และแทนที่ด้วยข้อมูลจากไฟล์ใหม่นี้เท่านั้น
                      </div>
                    </div>
                  </label>
                </div>
              </div>

            </div>
          </div>
        )}
      </ModalBody>

      <ModalFooter>
        {!previewData ? (
          <>
            <button
              type="button"
              onClick={handleModalClose}
              className="px-4 py-2.5 text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              disabled={!selectedFile || uploading}
              onClick={handleUploadAndPreview}
              className="px-5 py-2.5 text-sm font-semibold text-primary-foreground bg-primary hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl shadow-sm transition hover:scale-[1.01] active:scale-[0.99] flex items-center gap-2 cursor-pointer"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  กำลังตรวจสอบไฟล์...
                </>
              ) : (
                'อัปโหลดและตรวจสอบข้อมูล'
              )}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={handleCancelPreview}
              disabled={importing}
              className="px-4 py-2.5 text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              เลือกไฟล์ใหม่
            </button>
            <button
              type="button"
              disabled={
                previewData.validRows === 0 ||
                (previewData.invalidRows > 0 && !acknowledged) ||
                importing
              }
              onClick={handleConfirmImport}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl shadow-sm transition hover:scale-[1.01] active:scale-[0.99] flex items-center gap-2 cursor-pointer"
            >
              {importing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  กำลังนำเข้าข้อมูล...
                </>
              ) : (
                `ยืนยันนำเข้า (${previewData.validRows} รายการ)`
              )}
            </button>
          </>
        )}
      </ModalFooter>
    </Modal>
  );
}
