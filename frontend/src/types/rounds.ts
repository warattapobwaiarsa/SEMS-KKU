import { RoundStatus, SubCriteriaOption } from './criteria';
import { NestedCriteriaPayload } from './scholarship-type';
import type { AllocationAmountOption } from './allocation';

export type { AllocationAmountOption };

export interface ScholarshipRoundListItem {
  id: number;
  name: string;
  academicYear: number;
  semester: number;
  scholarshipTypeId?: number | null;
  scholarshipTypeName?: string | null;
  status: RoundStatus;
  criteriaId?: number | null;
  criteriaName?: string | null;
  applicantCount: number;
  createdAt: string;
  openedAt?: string | null;
  closedAt?: string | null;
  updatedAt: string;
}

export interface AssignedEvaluator {
  id: number;
  name: string;
  email: string;
  isActive: boolean;
}

export interface ScholarshipRoundDetail extends ScholarshipRoundListItem {
  scholarshipType?: {
    id: number;
    name: string;
    description?: string | null;
  } | null;
  criteria?: {
    id: number;
    name: string;
    targetScore?: number;
    subCriteria: {
      id: number;
      title: string;
      type: string;
      maxScore?: number | null;
      allowComment?: boolean;
      /** ตัวเลือกคะแนน (feature 1) */
      options?: SubCriteriaOption[];
    }[];
  } | null;
  /** true = การบันทึกตัวเลือกคะแนนจะ clone เกณฑ์เฉพาะรอบนี้ */
  criteriaWillClone?: boolean;
  amountOptions?: AllocationAmountOption[];
  totalBudget?: number;
  maxRecipients?: number | null;
  lastInvalidRowsCount: number;
  evaluators?: AssignedEvaluator[];
}

export interface CreateRoundPayload {
  name: string;
  academicYear: number;
  semester: number;
  criteriaId?: number;
  scholarshipTypeId?: number;
  criteria?: NestedCriteriaPayload;
  amountOptions: AllocationAmountOption[];
  totalBudget: number;
  maxRecipients: number;
  evaluatorIds: number[];
}

export interface UpdateRoundPayload {
  name?: string;
  academicYear?: number;
  semester?: number;
  scholarshipTypeId?: number;
  confirmCriteriaReset?: boolean;
  amountOptions?: AllocationAmountOption[];
  totalBudget?: number;
  maxRecipients?: number;
  evaluatorIds?: number[];
}

export interface OpenReadinessCheck {
  isReady: boolean;
  reasons: string[];
  applicantCount: number;
  criteriaName?: string | null;
  targetScore?: number;
  lastInvalidRowsCount: number;
}

export interface RoundStatusCounts {
  total: number;
  draft: number;
  open: number;
  closed: number;
}

export interface RoundListResponse {
  success: boolean;
  statusCode: number;
  data: ScholarshipRoundListItem[];
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    statusCounts?: RoundStatusCounts;
  };
}

export interface CloseStatusCheck {
  roundId: number;
  unsubmittedCount: number;
  applicants: {
    applicantId: number;
    studentCode: string;
    titlePrefix: string;
    firstName: string;
    lastName: string;
  }[];
}
