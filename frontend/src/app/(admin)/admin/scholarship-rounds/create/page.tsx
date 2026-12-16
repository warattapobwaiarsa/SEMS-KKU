'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createRound } from '@/services/rounds.service';
import {
  fetchAllScholarshipTypes,
  fetchScholarshipTypeById,
} from '@/services/scholarship-types.service';
import {
  fetchAllCriteria,
  fetchCriteriaById,
} from '@/services/criteria.service';
import {
  uploadAndPreviewExcel,
  confirmImportApplicants,
} from '@/services/applicants.service';
import {
  ScholarshipTypeListItem,
  ScholarshipTypeDetail,
  NestedSubCriteriaItem,
} from '@/types/scholarship-type';
import { CriteriaDetail } from '@/types/criteria';
import { CreateRoundPayload } from '@/types/rounds';
import { getCurrentAcademicYearBE } from '@/lib/constants';
import { ApiError } from '@/lib/api-client';
import { ExcelPreviewResponse } from '@/types/applicants';
import {
  ArrowRight,
  AlertCircle,
  Award,
  CheckCircle2,
  Upload,
  FileSpreadsheet,
  Plus,
  Sliders,
  Check,
  X,
  RotateCcw,
  FileText,
} from 'lucide-react';
import {
  Select,
  PageHeader,
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardFooter,
  Alert,
  Badge,
} from '@/components/ui';
import { CriteriaBuilder } from '@/components/scholarship-types/criteria-builder';
import { validateSubCriteriaOptions } from '@/components/admin/criteria-options-editor';
import {
  AmountOptionsEditor,
  validateAmountOptions,
  type AmountOptionDraft,
} from '@/components/rounds/amount-options-editor';
import { QuickCreateScholarshipTypeModal } from '@/components/scholarship-types/quick-create-scholarship-type-modal';
import { EvaluatorMultiSelect } from '@/components/rounds/evaluator-multi-select';

type CriteriaMode = 'DEFAULT' | 'CUSTOM';

export interface FormFieldErrors {
  scholarshipTypeId?: string;
  academicYear?: string;
  semester?: string;
  name?: string;
  totalBudget?: string;
  maxRecipients?: string;
  amountOptions?: string;
  evaluatorIds?: string;
  customCriteriaName?: string;
  criteriaScoreSum?: string;
  subCriteriaTitles?: string;
  criteriaOptions?: string;
  file?: string;
  general?: string;
}

export default function CreateScholarshipRoundPage() {
  const router = useRouter();

  // Basic Info State
  const [name, setName] = useState('');
  const [academicYear, setAcademicYear] = useState<number>(() =>
    getCurrentAcademicYearBE(),
  );
  const [semester, setSemester] = useState<number>(1);
  const [scholarshipTypeId, setScholarshipTypeId] = useState<number | undefined>(undefined);
  const [scholarshipTypes, setScholarshipTypes] = useState<ScholarshipTypeListItem[]>([]);
  const [amountOptions, setAmountOptions] = useState<AmountOptionDraft[]>([
    { amount: '' },
  ]);
  const [totalBudget, setTotalBudget] = useState<string>('');
  const [maxRecipients, setMaxRecipients] = useState<string>('');
  const [evaluatorIds, setEvaluatorIds] = useState<number[]>([]);

  // Criteria Configuration State
  const [criteriaMode, setCriteriaMode] = useState<CriteriaMode>('DEFAULT');
  const [customCriteriaName, setCustomCriteriaName] = useState('');
  const [customTargetScore, setCustomTargetScore] = useState<number>(100);
  const [customSubCriteria, setCustomSubCriteria] = useState<NestedSubCriteriaItem[]>([
    { sortOrder: 1, title: '', type: 'SCORED', maxScore: 100, allowComment: true },
  ]);
  const [selectedTypeDetail, setSelectedTypeDetail] = useState<ScholarshipTypeDetail | null>(null);
  const [loadingTypeDetail, setLoadingTypeDetail] = useState(false);
  const [availableCriteriaList, setAvailableCriteriaList] = useState<CriteriaDetail[]>([]);

  // Modal State
  const [isQuickTypeModalOpen, setIsQuickTypeModalOpen] = useState(false);

  // Applicant Import State (Optional in Draft)
  const [createdRoundId, setCreatedRoundId] = useState<number | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [previewData, setPreviewData] = useState<ExcelPreviewResponse | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Common Feedback State & Field-Level Error Map
  const [saving, setSaving] = useState(false);
  const [savingStepMessage, setSavingStepMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FormFieldErrors>({});
  const [emptyRowIndices, setEmptyRowIndices] = useState<number[]>([]);

  const clearFieldError = (fieldName: keyof FormFieldErrors) => {
    setFieldErrors((prev) => {
      if (!prev[fieldName]) return prev;
      const next = { ...prev };
      delete next[fieldName];
      return next;
    });
  };

  const scrollToFirstError = (errors: FormFieldErrors, emptyIndices?: number[]) => {
    // Priority: If specific subcriteria rows have empty titles, scroll & focus to the first empty row directly!
    if (errors.subCriteriaTitles && emptyIndices && emptyIndices.length > 0) {
      const rowInput = document.getElementById(`subcriteria-title-${emptyIndices[0]}`);
      if (rowInput) {
        rowInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
        rowInput.focus();
        return;
      }
    }

    const priorityList: Array<{ key: keyof FormFieldErrors; elementId: string }> = [
      { key: 'scholarshipTypeId', elementId: 'field-scholarshipTypeId' },
      { key: 'academicYear', elementId: 'field-academicYear' },
      { key: 'name', elementId: 'field-name' },
      { key: 'totalBudget', elementId: 'field-totalBudget' },
      { key: 'maxRecipients', elementId: 'field-maxRecipients' },
      { key: 'amountOptions', elementId: 'field-amountOptions' },
      { key: 'evaluatorIds', elementId: 'field-evaluators' },
      { key: 'customCriteriaName', elementId: 'criteriaName' },
      { key: 'criteriaScoreSum', elementId: 'field-criteriaScore' },
      { key: 'subCriteriaTitles', elementId: 'field-criteriaScore' },
      { key: 'criteriaOptions', elementId: 'field-criteriaScore' },
      { key: 'file', elementId: 'field-applicantFile' },
    ];

    for (const item of priorityList) {
      if (errors[item.key]) {
        const el = document.getElementById(item.elementId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) {
            el.focus();
          }
          break;
        }
      }
    }
  };

  const validateForm = (): { isValid: boolean; errors: FormFieldErrors; emptyIndices: number[] } => {
    const errors: FormFieldErrors = {};
    const emptyIndices: number[] = [];

    if (!scholarshipTypeId) {
      errors.scholarshipTypeId = 'กรุณาเลือกประเภททุนการศึกษาก่อนดำเนินการต่อ';
    }

    if (!academicYear) {
      errors.academicYear = 'กรุณาระบุปีการศึกษา (พ.ศ.)';
    } else if (academicYear < 2550 || academicYear > 2700) {
      errors.academicYear = 'ปีการศึกษาต้องอยู่ในช่วง พ.ศ. 2550–2700';
    }

    if (!name.trim()) {
      errors.name = 'กรุณาระบุชื่อรอบทุนการศึกษา (ห้ามเว้นว่าง)';
    }

    const parsedBudget = Number(totalBudget.replace(/,/g, '').trim());
    if (totalBudget.trim() === '' || Number.isNaN(parsedBudget) || parsedBudget < 0) {
      errors.totalBudget = 'กรุณาระบุงบประมาณรวมทั้งหมด (0 บาทขึ้นไป)';
    }

    const parsedMaxRecipients = Number(maxRecipients.trim());
    if (
      maxRecipients.trim() === '' ||
      !Number.isInteger(parsedMaxRecipients) ||
      parsedMaxRecipients < 1
    ) {
      errors.maxRecipients = 'กรุณาระบุจำนวนทุนการศึกษาที่ให้ได้ (อย่างน้อย 1 ทุน)';
    }

    const amountOptErr = validateAmountOptions(amountOptions);
    if (amountOptErr) {
      errors.amountOptions = amountOptErr;
    }

    if (evaluatorIds.length === 0) {
      errors.evaluatorIds = 'กรุณาเลือกผู้ประเมินประจำรอบทุนอย่างน้อย 1 คน';
    }

    if (criteriaMode === 'CUSTOM') {
      if (!customCriteriaName.trim()) {
        errors.customCriteriaName = 'กรุณาระบุชื่อชุดเกณฑ์เฉพาะรอบนี้';
      }

      const scoredItems = customSubCriteria.filter((s) => s.type === 'SCORED');
      if (scoredItems.length === 0) {
        errors.criteriaScoreSum = 'เกณฑ์การประเมินต้องมีเกณฑ์ย่อยแบบมีคะแนนอย่างน้อย 1 ข้อ';
      } else {
        const sum = scoredItems.reduce((acc, c) => acc + (Number(c.maxScore) || 0), 0);
        if (sum !== customTargetScore) {
          errors.criteriaScoreSum = `ผลรวมคะแนนย่อย (${sum} คะแนน) ต้องเท่ากับคะแนนเป้าหมาย (${customTargetScore} คะแนน) พอดี (ปัจจุบันขาด/เกิน ${Math.abs(customTargetScore - sum)} คะแนน)`;
        }
      }

      customSubCriteria.forEach((s, idx) => {
        if (!s.title.trim()) {
          emptyIndices.push(idx);
        }
      });

      if (emptyIndices.length > 0) {
        errors.subCriteriaTitles = 'กรุณากรอกชื่อเกณฑ์ย่อยให้ครบทุกข้อ (ห้ามเว้นว่าง)';
        setEmptyRowIndices(emptyIndices);
      } else {
        setEmptyRowIndices([]);
      }

      // Feature 1: ตรวจตัวเลือกคะแนน (dropdown) ด้วยกฎเดียวกับ backend
      for (const s of customSubCriteria) {
        if (s.type !== 'SCORED') continue;
        const optionError = validateSubCriteriaOptions(
          s.options ?? [],
          Number(s.maxScore) || 0,
        );
        if (optionError) {
          errors.criteriaOptions = `ข้อ "${s.title.trim() || 'ไม่มีชื่อ'}": ${optionError}`;
          break;
        }
      }
    } else {
      setEmptyRowIndices([]);
    }

    return {
      isValid: Object.keys(errors).length === 0,
      errors,
      emptyIndices,
    };
  };

  // Helper to map and apply criteria items into custom criteria state
  const applyCriteriaToCustomState = useCallback(
    (
      criteriaNamePrefix: string,
      targetScore: number,
      subCriteria: Array<{
        sortOrder?: number;
        title: string;
        type: string;
        maxScore?: number | null;
        allowComment?: boolean;
        options?: Array<{ label: string; score: number }>;
      }>
    ) => {
      setCustomTargetScore(targetScore || 100);
      setCustomCriteriaName(criteriaNamePrefix);
      setCustomSubCriteria(
        subCriteria.map((s, idx) => ({
          sortOrder: s.sortOrder ?? idx + 1,
          title: s.title,
          type: s.type as 'SCORED' | 'TEXT',
          maxScore: s.type === 'SCORED' ? (s.maxScore ?? null) : null,
          allowComment: s.allowComment ?? true,
          // Feature 1: คัดลอกตัวเลือกคะแนนไปด้วย ห้ามทำหลุดตอนสร้างรอบ
          ...(s.type === 'SCORED' && s.options && s.options.length > 0
            ? {
                options: s.options.map((option) => ({
                  label: option.label,
                  score: option.score,
                })),
              }
            : {}),
        }))
      );
      clearFieldError('customCriteriaName');
      clearFieldError('criteriaScoreSum');
      clearFieldError('subCriteriaTitles');
      setEmptyRowIndices([]);
    },
    []
  );

  // Load initial scholarship types and criteria list
  const loadInitialData = useCallback(async () => {
    try {
      const [types, criteria] = await Promise.all([
        fetchAllScholarshipTypes({ activeOnly: true }),
        fetchAllCriteria(),
      ]);
      setScholarshipTypes(types);
      setAvailableCriteriaList(criteria);
    } catch (err: unknown) {
      console.warn('Failed to load initial data:', err);
    }
  }, []);

  useEffect(() => {
    void loadInitialData();
  }, [loadInitialData]);

  // Selected scholarship type detail from list
  const selectedType = useMemo(() => {
    return scholarshipTypes.find((t) => t.id === scholarshipTypeId) ?? null;
  }, [scholarshipTypes, scholarshipTypeId]);

  // Handle scholarship type change with smart auto-fill & criteria auto-sync
  const handleTypeChange = async (selectedTypeId?: number) => {
    setScholarshipTypeId(selectedTypeId);
    setErrorMessage(null);
    clearFieldError('scholarshipTypeId');

    if (!selectedTypeId) {
      setSelectedTypeDetail(null);
      setCustomCriteriaName('');
      setCustomTargetScore(100);
      setCustomSubCriteria([
        { sortOrder: 1, title: '', type: 'SCORED', maxScore: 100, allowComment: true },
      ]);
      return;
    }

    const typeItem = scholarshipTypes.find((t) => t.id === selectedTypeId);
    if (typeItem) {
      // Auto-suggest round name if empty or default format
      if (!name.trim() || name.includes('ประจำภาคเรียนที่')) {
        setName(`${typeItem.name} ประจำภาคเรียนที่ ${semester}/${academicYear}`);
      }
      setCustomCriteriaName(`เกณฑ์เฉพาะรอบ ${typeItem.name} (${semester}/${academicYear})`);
    }

    try {
      setLoadingTypeDetail(true);
      const res = await fetchScholarshipTypeById(selectedTypeId);
      const detail = res.data;
      setSelectedTypeDetail(detail);

      // 1. If detail has defaultCriteria with subCriteria, populate custom state from it
      if (detail.defaultCriteria?.subCriteria && detail.defaultCriteria.subCriteria.length > 0) {
        applyCriteriaToCustomState(
          `เกณฑ์เฉพาะรอบ ${detail.name} (${semester}/${academicYear})`,
          detail.defaultCriteria.targetScore ?? 100,
          detail.defaultCriteria.subCriteria
        );
      } else if (detail.defaultCriteriaId) {
        // Fallback: fetch directly from criteria service
        try {
          const critRes = await fetchCriteriaById(detail.defaultCriteriaId);
          if (critRes.data?.subCriteria && critRes.data.subCriteria.length > 0) {
            applyCriteriaToCustomState(
              `เกณฑ์เฉพาะรอบ ${detail.name} (${semester}/${academicYear})`,
              critRes.data.targetScore ?? 100,
              critRes.data.subCriteria
            );
          }
        } catch (err: unknown) {
          const msg =
            err instanceof Error
              ? err.message
              : 'ไม่สามารถโหลดเกณฑ์เริ่มต้นของประเภททุนได้';
          setErrorMessage(
            `${msg} — ระบบจะใช้เกณฑ์ว่างเริ่มต้นให้ กรุณาตรวจสอบเกณฑ์ก่อนบันทึก`,
          );
        }
      } else {
        // Type has no default criteria: leave 1 clean blank scored row
        setCustomTargetScore(100);
        setCustomSubCriteria([
          { sortOrder: 1, title: '', type: 'SCORED', maxScore: 100, allowComment: true },
        ]);
      }
    } catch (err: unknown) {
      console.warn('Failed to load scholarship type details:', err);
    } finally {
      setLoadingTypeDetail(false);
    }
  };

  // Revert custom criteria back to the selected type's default criteria
  const handleResetToDefaultCriteria = () => {
    if (selectedTypeDetail?.defaultCriteria?.subCriteria && selectedTypeDetail.defaultCriteria.subCriteria.length > 0) {
      applyCriteriaToCustomState(
        `เกณฑ์เฉพาะรอบ ${selectedTypeDetail.name} (${semester}/${academicYear})`,
        selectedTypeDetail.defaultCriteria.targetScore ?? 100,
        selectedTypeDetail.defaultCriteria.subCriteria
      );
    } else if (selectedType?.defaultCriteriaId) {
      void fetchCriteriaById(selectedType.defaultCriteriaId).then((res) => {
        if (res.data?.subCriteria) {
          applyCriteriaToCustomState(
            `เกณฑ์เฉพาะรอบ ${selectedType.name} (${semester}/${academicYear})`,
            res.data.targetScore ?? 100,
            res.data.subCriteria
          );
        }
      });
    }
  };

  // Clone from any template criteria in system
  const handleCloneFromTemplateCriteria = async (criteriaId: number) => {
    if (!criteriaId) return;
    try {
      setLoadingTypeDetail(true);
      const res = await fetchCriteriaById(criteriaId);
      const crit = res.data;
      if (crit && crit.subCriteria) {
        applyCriteriaToCustomState(
          `เกณฑ์เฉพาะรอบ ${selectedType?.name || name.trim() || 'ทุนการศึกษา'} (จาก ${crit.name})`,
          crit.targetScore ?? 100,
          crit.subCriteria
        );
      }
    } catch (err: unknown) {
      console.warn('Failed to clone criteria template:', err);
    } finally {
      setLoadingTypeDetail(false);
    }
  };

  // Re-generate suggested name when year or semester changes
  const handleSemesterOrYearChange = (newSem: number, newYear: number) => {
    setSemester(newSem);
    setAcademicYear(newYear);
    if (selectedType && (!name.trim() || name.includes('ประจำภาคเรียนที่'))) {
      setName(`${selectedType.name} ประจำภาคเรียนที่ ${newSem}/${newYear}`);
    }
    if (selectedType && (!customCriteriaName.trim() || customCriteriaName.includes('เกณฑ์เฉพาะรอบ'))) {
      setCustomCriteriaName(`เกณฑ์เฉพาะรอบ ${selectedType.name} (${newSem}/${newYear})`);
    }
  };

  // Handle Quick Create Scholarship Type Success
  const handleQuickTypeSuccess = async (createdType: ScholarshipTypeDetail) => {
    await loadInitialData();
    setScholarshipTypeId(createdType.id);
    setSelectedTypeDetail(createdType);
    setName(`${createdType.name} ประจำภาคเรียนที่ ${semester}/${academicYear}`);
    setCustomCriteriaName(`เกณฑ์เฉพาะรอบ ${createdType.name} (${semester}/${academicYear})`);
    if (createdType.defaultCriteria?.subCriteria && createdType.defaultCriteria.subCriteria.length > 0) {
      applyCriteriaToCustomState(
        `เกณฑ์เฉพาะรอบ ${createdType.name} (${semester}/${academicYear})`,
        createdType.defaultCriteria.targetScore ?? 100,
        createdType.defaultCriteria.subCriteria
      );
    } else {
      setCustomTargetScore(100);
      setCustomSubCriteria([
        { sortOrder: 1, title: '', type: 'SCORED', maxScore: 100, allowComment: true },
      ]);
    }
    setErrorMessage(null);
  };

  // Helper to format file size
  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  // Drag and Drop & File Processing
  const processSelectedFile = (file: File) => {
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setErrorMessage('กรุณาเลือกไฟล์ที่มีนามสกุล .xlsx เท่านั้น (ตามกฎ BR-IMP-02)');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setErrorMessage('ขนาดไฟล์ต้องไม่เกิน 50 MB (ตามกฎ BR-IMP-02)');
      return;
    }
    setSelectedFile(file);
    setPreviewData(null);
    setAcknowledged(false);
    setErrorMessage(null);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processSelectedFile(e.target.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processSelectedFile(e.dataTransfer.files[0]);
    }
  };

  // Submit Handler: Orchestrates Round Creation + Optional Applicant Import with Inline Errors & Auto-scroll
  const handleSaveRound = async (importFileIfPresent: boolean = true) => {
    setErrorMessage(null);

    // 1. Validate Form on Client-side
    const { isValid, errors, emptyIndices } = validateForm();
    if (!isValid) {
      setFieldErrors(errors);
      scrollToFirstError(errors, emptyIndices);
      return;
    }

    try {
      setSaving(true);
      setSavingStepMessage('กำลังสร้างรอบทุนการศึกษา...');

      const payload: CreateRoundPayload = {
        name: name.trim(),
        academicYear: Number(academicYear),
        semester: Number(semester),
        scholarshipTypeId: Number(scholarshipTypeId),
        totalBudget: Number(totalBudget.replace(/,/g, '').trim()),
        maxRecipients: Number(maxRecipients.trim()),
        amountOptions: amountOptions.map((opt, idx) => ({
          amount: Number(opt.amount),
          sortOrder: idx + 1,
        })),
        evaluatorIds,
      };

      if (criteriaMode === 'DEFAULT') {
        // Backend auto-links scholarshipType.defaultCriteriaId
      } else if (criteriaMode === 'CUSTOM') {
        // Contextual auto-naming to avoid CRITERIA_NAME_DUPLICATE (BR-CRT-01)
        const finalCriteriaName = customCriteriaName.trim() || `เกณฑ์เฉพาะรอบ ${name.trim()}`;
        payload.criteria = {
          name: finalCriteriaName,
          targetScore: customTargetScore,
          subCriteria: customSubCriteria,
        };
      }

      // 1. Create the scholarship round
      const res = await createRound(payload);
      const newId = res.data.id;
      setCreatedRoundId(newId);

      // 2. If a file is selected and should be imported
      if (importFileIfPresent && selectedFile) {
        setSavingStepMessage('กำลังตรวจสอบและอ่านไฟล์ Excel...');
        try {
          const previewRes = await uploadAndPreviewExcel(newId, selectedFile);
          setPreviewData(previewRes);

          // If no invalid rows, confirm import automatically!
          if (previewRes.invalidRows === 0) {
            setSavingStepMessage('กำลังบันทึกรายชื่อผู้สมัคร...');
            await confirmImportApplicants(newId, {
              previewToken: previewRes.previewToken,
              acknowledgedInvalidRows: false,
            });
            router.push(`/admin/scholarship-rounds/${newId}`);
            return;
          } else {
            // If there are invalid rows, stop and let user acknowledge in UI
            setSaving(false);
            setSavingStepMessage(null);
            return;
          }
        } catch (excelErr: unknown) {
          const msg = excelErr instanceof Error ? excelErr.message : 'ไม่สามารถประมวลผลไฟล์ Excel ได้';
          setErrorMessage(`สร้างรอบทุนสำเร็จแล้ว แต่เกิดข้อผิดพลาดกับไฟล์ผู้สมัคร: ${msg}`);
          setSaving(false);
          setSavingStepMessage(null);
          return;
        }
      }

      // No file to import -> redirect immediately
      router.push(`/admin/scholarship-rounds/${newId}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการสร้างรอบทุน';
      const errorCode = err instanceof ApiError ? err.errorCode : undefined;
      const newBackendErrors: FormFieldErrors = {};

      if (errorCode === 'CRITERIA_NAME_DUPLICATE' || (msg.includes('ชื่อเกณฑ์') && msg.includes('มีอยู่แล้ว'))) {
        newBackendErrors.customCriteriaName = msg;
        setFieldErrors((prev) => ({ ...prev, ...newBackendErrors }));
        scrollToFirstError(newBackendErrors);
      } else if (errorCode === 'SCHOLARSHIP_TYPE_INACTIVE' || msg.includes('ประเภททุนนี้ถูกปิดการใช้งาน')) {
        newBackendErrors.scholarshipTypeId = msg;
        setFieldErrors((prev) => ({ ...prev, ...newBackendErrors }));
        scrollToFirstError(newBackendErrors);
      } else if (errorCode === 'CRITERIA_SUM_NOT_100' || msg.includes('ผลรวมคะแนนต้องเท่ากับ')) {
        newBackendErrors.criteriaScoreSum = msg;
        setFieldErrors((prev) => ({ ...prev, ...newBackendErrors }));
        scrollToFirstError(newBackendErrors);
      } else if (
        errorCode === 'EVALUATOR_REQUIRED' ||
        errorCode === 'INVALID_EVALUATOR_SELECTION' ||
        msg.includes('ผู้ประเมิน')
      ) {
        newBackendErrors.evaluatorIds = msg;
        setFieldErrors((prev) => ({ ...prev, ...newBackendErrors }));
        scrollToFirstError(newBackendErrors);
      } else {
        setErrorMessage(msg);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }

      setSaving(false);
      setSavingStepMessage(null);
    }
  };

  // Secondary Confirm Import Handler (used when file had invalid rows and required acknowledgment)
  const handleConfirmImport = async () => {
    if (!createdRoundId || !previewData) return;
    try {
      setImporting(true);
      setErrorMessage(null);
      await confirmImportApplicants(createdRoundId, {
        previewToken: previewData.previewToken,
        acknowledgedInvalidRows: previewData.invalidRows > 0 ? acknowledged : false,
      });
      router.push(`/admin/scholarship-rounds/${createdRoundId}`);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการนำเข้าผู้สมัคร');
      setImporting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 w-full max-w-7xl mx-auto pb-16">
      {/* Page Header */}
      <PageHeader
        title="สร้างรอบทุนการศึกษาใหม่"
        backHref="/admin/scholarship-rounds"
        backLabel="กลับสู่หน้ารายการรอบทุนการศึกษา"
      />

      {/* Global Error Alert */}
      {errorMessage && (
        <Alert variant="destructive">
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold block">เกิดข้อผิดพลาด</span>
              <span className="text-xs">{errorMessage}</span>
            </div>
          </div>
        </Alert>
      )}

      {/* Main Single-Page Form */}
      <div className="space-y-6">

        {/* Card 1: ข้อมูลหลักและประเภททุนการศึกษา */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Award className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle>1. ข้อมูลรอบทุนและประเภททุนการศึกษา</CardTitle>
                </div>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            {/* Scholarship Type Dropdown + Quick Add */}
            <div className="space-y-1.5" id="field-scholarshipTypeId">
              <div className="flex items-center justify-between">
                <label htmlFor="typeSelect" className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <span>ประเภททุนการศึกษา</span>
                  <span className="text-destructive">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setIsQuickTypeModalOpen(true)}
                  className="text-xs font-semibold text-primary hover:text-primary/80 flex items-center gap-1 hover:underline cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>สร้างประเภททุนใหม่</span>
                </button>
              </div>

              <div className={fieldErrors.scholarshipTypeId ? 'ring-2 ring-destructive/30 rounded-xl' : ''}>
                <Select
                  id="typeSelect"
                  value={scholarshipTypeId ?? ''}
                  onChange={(e) => {
                    void handleTypeChange(e.target.value ? parseInt(e.target.value) : undefined);
                    clearFieldError('scholarshipTypeId');
                  }}
                >
                  <option value="">-- กรุณาเลือกประเภททุนการศึกษา --</option>
                  {scholarshipTypes.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </Select>
              </div>

              {fieldErrors.scholarshipTypeId && (
                <p className="text-xs text-destructive font-medium mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{fieldErrors.scholarshipTypeId}</span>
                </p>
              )}

              {selectedType && (
                <p className="text-xs text-muted-foreground italic mt-1">
                  คำอธิบาย: {selectedType.description || 'ไม่มีคำอธิบายระบุไว้'}
                </p>
              )}
            </div>

            {/* Academic Year & Semester */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5" id="field-academicYear">
                <label htmlFor="academicYear" className="block text-xs font-semibold text-foreground">
                  ปีการศึกษา (พ.ศ.) <span className="text-destructive">*</span>
                </label>
                <input
                  id="academicYear"
                  type="number"
                  min={2550}
                  max={2700}
                  required
                  value={academicYear}
                  onChange={(e) => {
                    handleSemesterOrYearChange(semester, parseInt(e.target.value) || 2569);
                    clearFieldError('academicYear');
                  }}
                  onWheel={(e) => e.currentTarget.blur()}
                  className={`w-full px-3.5 py-2.5 text-sm font-mono bg-background border rounded-xl focus:outline-none focus:ring-2 transition ${
                    fieldErrors.academicYear
                      ? 'border-destructive focus:ring-destructive/20'
                      : 'border-border focus:ring-primary/20 focus:border-primary'
                  }`}
                />
                {academicYear >= 2000 && academicYear <= 2150 && (
                  <div className="flex items-center gap-2 pt-1 text-xs text-amber-700 bg-amber-50 border border-amber-200/80 p-2 rounded-lg">
                    <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      ตรวจพบปี ค.ศ. ({academicYear}) ต้องการแปลงเป็น พ.ศ. ({academicYear + 543}) หรือไม่?
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSemesterOrYearChange(semester, academicYear + 543)}
                      className="font-semibold text-primary underline hover:text-primary/80 cursor-pointer ml-auto shrink-0"
                    >
                      แปลงทันที
                    </button>
                  </div>
                )}
                {fieldErrors.academicYear && (
                  <p className="text-xs text-destructive font-medium mt-1 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{fieldErrors.academicYear}</span>
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="semester" className="block text-xs font-semibold text-foreground">
                  ภาคการศึกษา <span className="text-destructive">*</span>
                </label>
                <Select
                  id="semester"
                  value={semester}
                  onChange={(e) => handleSemesterOrYearChange(parseInt(e.target.value) || 1, academicYear)}
                >
                  <option value={1}>ภาคเรียนที่ 1</option>
                  <option value={2}>ภาคเรียนที่ 2</option>
                </Select>
              </div>
            </div>

            {/* Round Name */}
            <div className="space-y-1.5" id="field-name">
              <label htmlFor="roundName" className="block text-xs font-semibold text-foreground">
                ชื่อรอบทุนการศึกษา <span className="text-destructive">*</span>
              </label>
              <input
                id="roundName"
                type="text"
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  clearFieldError('name');
                }}
                placeholder="เช่น ทุนช่วยเหลือนักศึกษาขาดแคลนทุนทรัพย์ ประจำภาคเรียนที่ 1/2569"
                className={`w-full px-3.5 py-2.5 text-sm bg-background border rounded-xl focus:outline-none focus:ring-2 transition ${
                  fieldErrors.name
                    ? 'border-destructive focus:ring-destructive/20'
                    : 'border-border focus:ring-primary/20 focus:border-primary'
                }`}
              />
              {fieldErrors.name && (
                <p className="text-xs text-destructive font-medium mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{fieldErrors.name}</span>
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              <div id="field-totalBudget" className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground block">
                  งบประมาณรวมทั้งหมดประจำรอบ (บาท) <span className="text-destructive">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={totalBudget}
                    onChange={(e) => {
                      setTotalBudget(e.target.value);
                      clearFieldError('totalBudget');
                    }}
                    onWheel={(e) => e.currentTarget.blur()}
                    placeholder="เช่น 100000"
                    className={`w-full px-3.5 py-2.5 pr-12 text-sm font-mono font-semibold rounded-xl border bg-background focus:outline-none focus:ring-2 transition-all ${
                      fieldErrors.totalBudget
                        ? 'border-destructive focus:ring-destructive/20'
                        : 'border-border focus:ring-primary/20 focus:border-primary'
                    }`}
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                    บาท
                  </span>
                </div>
                {fieldErrors.totalBudget && (
                  <p className="text-xs text-destructive font-medium mt-1 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{fieldErrors.totalBudget}</span>
                  </p>
                )}
              </div>

              <div id="field-maxRecipients" className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground block">
                  จำนวนทุนการศึกษาที่ให้ได้สูงสุด (คน/ทุน) <span className="text-destructive">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={maxRecipients}
                    onChange={(e) => {
                      setMaxRecipients(e.target.value);
                      clearFieldError('maxRecipients');
                    }}
                    onWheel={(e) => e.currentTarget.blur()}
                    placeholder="เช่น 5"
                    className={`w-full px-3.5 py-2.5 pr-12 text-sm font-mono font-semibold rounded-xl border bg-background focus:outline-none focus:ring-2 transition-all ${
                      fieldErrors.maxRecipients
                        ? 'border-destructive focus:ring-destructive/20'
                        : 'border-border focus:ring-primary/20 focus:border-primary'
                    }`}
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                    ทุน
                  </span>
                </div>
                {fieldErrors.maxRecipients && (
                  <p className="text-xs text-destructive font-medium mt-1 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{fieldErrors.maxRecipients}</span>
                  </p>
                )}
              </div>
            </div>

            <div id="field-amountOptions" className="space-y-1.5 pt-2">
              <label className="text-xs font-semibold text-foreground block">
                ตัวเลือกจำนวนเงินทุน (สำหรับเลือกแบบ Dropdown ในหน้าจัดสรรทุน){' '}
                <span className="text-destructive">*</span>
              </label>
              <AmountOptionsEditor
                options={amountOptions}
                error={fieldErrors.amountOptions}
                onChange={(next) => {
                  setAmountOptions(next);
                  clearFieldError('amountOptions');
                }}
              />
            </div>

            <div id="field-evaluators" className="space-y-1.5 pt-2 border-t border-border/60">
              <label className="text-xs font-semibold text-foreground block">
                ผู้ประเมินประจำรอบทุน (Select Evaluators) <span className="text-destructive">*</span>
              </label>
              <p className="text-xs text-muted-foreground">
                เฉพาะผู้ประเมินที่ถูกเลือกเท่านั้นที่จะมองเห็นและเข้าไปประเมินรอบทุนนี้ได้เมื่อเปิดรอบ (ต้องเลือกอย่างน้อย 1 คน)
              </p>
              <EvaluatorMultiSelect
                id="round-evaluators-select"
                selectedIds={evaluatorIds}
                error={Boolean(fieldErrors.evaluatorIds)}
                onChange={(nextIds) => {
                  setEvaluatorIds(nextIds);
                  clearFieldError('evaluatorIds');
                }}
              />
              {fieldErrors.evaluatorIds && (
                <p className="text-xs text-destructive mt-1 flex items-center gap-1">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  {fieldErrors.evaluatorIds}
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Card 2: กำหนดเกณฑ์การประเมินประจำรอบ */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Sliders className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle>2. กำหนดเกณฑ์การประเมินประจำรอบ</CardTitle>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {criteriaMode === 'DEFAULT' && (
                  <Badge variant="outline" className="text-xs font-mono font-bold bg-blue-50 text-blue-700 border-blue-200">
                    เกณฑ์มาตรฐานประจำประเภททุน
                  </Badge>
                )}
                {criteriaMode === 'CUSTOM' && (
                  <Badge variant="outline" className="text-xs font-mono font-bold bg-emerald-50 text-emerald-700 border-emerald-200">
                    เกณฑ์เฉพาะรอบ (เป้าหมาย {customTargetScore} คะแนน)
                  </Badge>
                )}
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            {/* 2 Modes Radio Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Mode 1: Default */}
              <label
                className={`flex flex-col justify-between p-4 rounded-2xl border cursor-pointer transition-all ${
                  criteriaMode === 'DEFAULT'
                    ? 'border-primary bg-primary/5 ring-1 ring-primary/20'
                    : 'border-border bg-background hover:bg-muted/30'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-foreground">ใช้เกณฑ์มาตรฐาน</span>
                    <input
                      type="radio"
                      name="criteriaMode"
                      value="DEFAULT"
                      checked={criteriaMode === 'DEFAULT'}
                      onChange={() => setCriteriaMode('DEFAULT')}
                      className="text-primary focus:ring-primary"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    ดึงเกณฑ์แม่แบบเริ่มต้นที่ผูกไว้กับประเภททุนมาใช้งานทันที
                  </p>
                </div>
              </label>

              {/* Mode 2: Custom / Clone */}
              <label
                className={`flex flex-col justify-between p-4 rounded-2xl border cursor-pointer transition-all ${
                  criteriaMode === 'CUSTOM'
                    ? 'border-primary bg-primary/5 ring-1 ring-primary/20'
                    : 'border-border bg-background hover:bg-muted/30'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-foreground">ปรับแต่งเฉพาะรอบนี้</span>
                    <input
                      type="radio"
                      name="criteriaMode"
                      value="CUSTOM"
                      checked={criteriaMode === 'CUSTOM'}
                      onChange={() => setCriteriaMode('CUSTOM')}
                      className="text-primary focus:ring-primary"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    ปรับคะแนนเต็มเป้าหมาย สลับข้อความ/มีคะแนน หรือแก้ไขเกณฑ์ย่อยเฉพาะรอบนี้
                  </p>
                </div>
              </label>
            </div>

            {/* Custom Mode: Render Reusable CriteriaBuilder */}
            {criteriaMode === 'CUSTOM' && (
              <div className="pt-4 border-t border-border/80 space-y-4 animate-in fade-in">
                {/* Status & Helper Toolbar for Custom Criteria */}
                {loadingTypeDetail ? (
                  <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/80 text-blue-800 dark:bg-blue-950/40 dark:border-blue-800 dark:text-blue-300 text-xs flex items-center gap-2">
                    <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin shrink-0" />
                    <span>กำลังดึงรายการเกณฑ์การประเมินเริ่มต้นของประเภททุน...</span>
                  </div>
                ) : selectedTypeDetail?.defaultCriteria ? (
                  <div className="p-3.5 rounded-xl bg-muted/40 border border-border/80 text-xs flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Sliders className="w-4 h-4 text-primary shrink-0" />
                      <span>
                        คัดลอกเกณฑ์เริ่มต้นจาก: <strong className="text-foreground">{selectedTypeDetail.defaultCriteria.name}</strong>{' '}
                        ({selectedTypeDetail.defaultCriteria.subCriteria?.length || 0} ข้อ, เป้าหมาย {customTargetScore} คะแนน)
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleResetToDefaultCriteria}
                      className="text-xs h-7 px-2.5 flex items-center gap-1.5 hover:bg-background"
                      title="คืนค่าเกณฑ์ย่อยและคะแนนกลับเป็นเกณฑ์มาตรฐานของประเภททุนนี้"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>รีเซ็ตเป็นเกณฑ์มาตรฐานของทุนนี้</span>
                    </Button>
                  </div>
                ) : !scholarshipTypeId ? (
                  <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200/80 text-xs text-amber-800 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>ยังไม่ได้เลือกประเภททุนการศึกษาในข้อ 1 (แนะนำให้เลือกประเภททุนก่อน เพื่อให้ระบบดึงเกณฑ์มาตรฐานมาเป็นค่าเริ่มต้นให้อัตโนมัติ)</span>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200/80 text-xs text-amber-800 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>ประเภททุนนี้ไม่มีเกณฑ์มาตรฐานเริ่มต้น ท่านสามารถกำหนดหัวข้อประเมินใหม่ด้านล่าง หรือเลือกคัดลอกจากเกณฑ์แม่แบบอื่นในระบบ</span>
                  </div>
                )}

                {/* Optional: Clone from another criteria in system */}
                {availableCriteriaList.length > 0 && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/20 p-2.5 rounded-xl border border-border/60 flex-wrap">
                    <FileText className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    <span>หรือเลือกคัดลอกจากชุดเกณฑ์อื่นในระบบ:</span>
                    <select
                      className="px-2.5 py-1 text-xs bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) {
                          void handleCloneFromTemplateCriteria(Number(e.target.value));
                          e.target.value = '';
                        }
                      }}
                    >
                      <option value="" disabled>-- เลือกชุดเกณฑ์ที่ต้องการคัดลอก --</option>
                      {availableCriteriaList.map((crit) => (
                        <option key={crit.id} value={crit.id}>
                          {crit.name} ({crit.subCriteria?.length || 0} ข้อ, {crit.targetScore} คะแนน)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Reused CriteriaBuilder Component with inline error container */}
                <div id="field-criteriaScore" className="space-y-3">
                  {fieldErrors.criteriaScoreSum && (
                    <div className="p-3.5 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-xs font-semibold flex items-center gap-2 shadow-xs">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{fieldErrors.criteriaScoreSum}</span>
                    </div>
                  )}
                  {fieldErrors.subCriteriaTitles && (
                    <div className="p-3.5 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-xs font-semibold flex items-center gap-2 shadow-xs">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{fieldErrors.subCriteriaTitles}</span>
                    </div>
                  )}
                  {fieldErrors.criteriaOptions && (
                    <div className="p-3.5 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-xs font-semibold flex items-center gap-2 shadow-xs">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{fieldErrors.criteriaOptions}</span>
                    </div>
                  )}

                  <CriteriaBuilder
                    scholarshipTypeName={selectedType?.name || 'ทุนการศึกษา'}
                    criteriaName={customCriteriaName}
                    nameError={fieldErrors.customCriteriaName}
                    emptyTitleIndices={emptyRowIndices}
                    onCriteriaNameChange={(newName) => {
                      setCustomCriteriaName(newName);
                      clearFieldError('customCriteriaName');
                    }}
                    targetScore={customTargetScore}
                    onTargetScoreChange={(score) => {
                      setCustomTargetScore(score);
                      clearFieldError('criteriaScoreSum');
                    }}
                    subCriteria={customSubCriteria}
                    onSubCriteriaChange={(items) => {
                      setCustomSubCriteria(items);
                      clearFieldError('criteriaScoreSum');
                      clearFieldError('subCriteriaTitles');
                      clearFieldError('criteriaOptions');
                      setEmptyRowIndices([]);
                    }}
                  />
                </div>
              </div>
            )}

            {/* Mode 1 Preview: Default Rubric Summary */}
            {criteriaMode === 'DEFAULT' && (
              <div className="p-4 rounded-xl bg-muted/20 border border-border/80 text-xs text-muted-foreground space-y-1">
                {selectedType && !selectedType.defaultCriteriaId ? (
                  <div className="space-y-1 text-amber-800 dark:text-amber-300">
                    <div className="font-semibold flex items-center gap-1.5">
                      <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
                      <span>ประเภททุนนี้ยังไม่มีเกณฑ์แม่แบบเริ่มต้น</span>
                    </div>
                    <p className="text-xs text-amber-700 dark:text-amber-400 leading-relaxed">
                      กรุณาเลือก &ldquo;ปรับแต่งเฉพาะรอบนี้&rdquo; เพื่อกำหนดเกณฑ์การประเมินสำหรับรอบทุนนี้
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="font-semibold text-foreground flex items-center gap-1.5">
                      <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span>
                        {loadingTypeDetail ? (
                          'กำลังโหลดข้อมูลเกณฑ์มาตรฐานประจำประเภททุน...'
                        ) : selectedType?.defaultCriteriaName || selectedTypeDetail?.defaultCriteria?.name ? (
                          `ระบบจะใช้เกณฑ์มาตรฐาน "${selectedTypeDetail?.defaultCriteria?.name || selectedType?.defaultCriteriaName}"${
                            (selectedTypeDetail?.defaultCriteria?.subCriteria?.length ?? selectedType?.subCriteriaCount)
                              ? ` (${selectedTypeDetail?.defaultCriteria?.subCriteria?.length ?? selectedType?.subCriteriaCount} ข้อ, เป้าหมาย ${selectedTypeDetail?.defaultCriteria?.targetScore ?? 100} คะแนน)`
                              : ''
                          } โดยอัตโนมัติ`
                        ) : (
                          'ระบบจะใช้เกณฑ์แม่แบบเริ่มต้นประจำประเภททุนโดยอัตโนมัติ'
                        )}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      เมื่อบันทึกรอบทุน เกณฑ์การประเมินจะถูกผูกกับรอบนี้ทันทีโดยไม่ต้องตั้งค่าเพิ่มเติม
                    </p>
                  </>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Card 3: รายชื่อผู้สมัคร (Optional — นำเข้าทันทีหรือภายหลังได้) */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Upload className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle>3. รายชื่อผู้สมัคร </CardTitle>
                </div>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {/* Case A: File has been submitted and previewed with invalid rows waiting for acknowledgment */}
            {previewData ? (
              <div className="space-y-4 border border-amber-500/40 rounded-2xl p-5 bg-amber-500/5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-foreground text-sm flex items-center gap-2">
                      <FileSpreadsheet className="w-4 h-4 text-primary" />
                      <span>{selectedFile?.name}</span>
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      พบข้อมูลทั้งหมด {previewData.totalRows} แถว
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                      แถวที่ถูกต้อง {previewData.validRows} แถว
                    </span>
                    {previewData.invalidRows > 0 && (
                      <span className="px-3 py-1 rounded-full text-xs font-semibold bg-destructive/10 text-destructive border border-destructive/20">
                        แถวที่ไม่ผ่าน {previewData.invalidRows} แถว
                      </span>
                    )}
                  </div>
                </div>

                {previewData.invalidRows > 0 && (
                  <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acknowledged}
                      onChange={(e) => setAcknowledged(e.target.checked)}
                      className="mt-0.5 rounded border-amber-400 text-primary focus:ring-primary"
                    />
                    <span>
                      รับทราบว่ามีแถวที่ไม่ผ่านเกณฑ์ {previewData.invalidRows} แถว และต้องการนำเข้าเฉพาะแถวที่ถูกต้อง ({previewData.validRows} คน)
                    </span>
                  </label>
                )}

                <div className="flex items-center justify-between pt-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (createdRoundId) {
                        router.push(`/admin/scholarship-rounds/${createdRoundId}`);
                      }
                    }}
                  >
                    ข้ามการนำเข้าไฟล์นี้ แล้วไปหน้ารายละเอียดรอบทุน
                  </Button>
                  <Button
                    type="button"
                    disabled={importing || previewData.validRows === 0 || (previewData.invalidRows > 0 && !acknowledged)}
                    isLoading={importing}
                    onClick={handleConfirmImport}
                    leftIcon={<CheckCircle2 className="w-4 h-4" />}
                  >
                    ยืนยันนำเข้าผู้สมัคร ({previewData.validRows} คน)
                  </Button>
                </div>
              </div>
            ) : selectedFile ? (
              /* Case B: File is selected and staged, ready to be created with round */
              <div className="p-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 flex items-center justify-between gap-4 transition-all">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-foreground truncate">{selectedFile.name}</div>
                    <div className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
                      <span className="font-mono">{formatFileSize(selectedFile.size)}</span>
                      <span>•</span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 inline text-emerald-600" /> พร้อมนำเข้าอัตโนมัติเมื่อกดสร้างรอบทุน
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    เปลี่ยนไฟล์
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSelectedFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            ) : (
              /* Case C: Active Direct Dropzone (Default view) */
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all ${
                  isDragging
                    ? 'border-primary bg-primary/10 ring-2 ring-primary/20 scale-[1.005]'
                    : 'border-border hover:border-primary/60 bg-muted/10 hover:bg-muted/20'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx"
                  onChange={handleFileInputChange}
                  className="hidden"
                />
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div className="space-y-1 mt-2.5">
                  <p className="text-xs font-semibold text-foreground">
                    คลิกเพื่อเลือกไฟล์ หรือลากไฟล์รายชื่อผู้สมัคร (.xlsx) มาวางที่นี่
                  </p>
                  <p className="text-xs text-muted-foreground">
                    ขนาดไฟล์ไม่เกิน 50 MB
                  </p>
                </div>
              </div>
            )}

            {fieldErrors.file && (
              <p className="text-xs text-destructive font-medium mt-2 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{fieldErrors.file}</span>
              </p>
            )}
          </CardContent>

          {/* Form Actions Footer */}
          <CardFooter className="flex items-center justify-between pt-4 border-t border-border/80">
            <Link href="/admin/scholarship-rounds">
              <Button type="button" variant="ghost">
                ยกเลิก
              </Button>
            </Link>

            <div className="flex items-center gap-2">
              {selectedFile ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saving}
                    onClick={() => handleSaveRound(false)}
                  >
                    บันทึกร่าง (ไม่นำเข้าไฟล์)
                  </Button>
                  <Button
                    type="button"
                    disabled={saving}
                    isLoading={saving}
                    onClick={() => handleSaveRound(true)}
                    className="bg-primary text-primary-foreground hover:bg-primary/90"
                    rightIcon={<CheckCircle2 className="h-4 w-4" />}
                  >
                    {saving && savingStepMessage ? savingStepMessage : 'สร้างรอบทุนพร้อมนำเข้าผู้สมัคร'}
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  disabled={saving}
                  isLoading={saving}
                  onClick={() => handleSaveRound(false)}
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  {saving && savingStepMessage ? savingStepMessage : 'สร้างรอบทุนการศึกษา (บันทึกร่าง)'}
                </Button>
              )}
            </div>
          </CardFooter>
        </Card>

      </div>

      {/* Quick Create Scholarship Type Modal */}
      <QuickCreateScholarshipTypeModal
        isOpen={isQuickTypeModalOpen}
        onClose={() => setIsQuickTypeModalOpen(false)}
        onSuccess={handleQuickTypeSuccess}
      />
    </div>
  );
}
