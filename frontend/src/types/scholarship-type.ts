import type { SubCriteriaOption, SubCriteriaOptionInput } from './criteria';

export interface ScholarshipTypeListItem {
  id: number;
  name: string;
  description?: string | null;
  defaultCriteriaId?: number | null;
  defaultCriteriaName?: string | null;
  subCriteriaCount?: number;
  isActive: boolean;
  roundsCount: number;
  canDelete?: boolean;
  hasOpenOrClosedRounds?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ScholarshipTypeDetail {
  id: number;
  name: string;
  description?: string | null;
  defaultCriteriaId?: number | null;
  defaultCriteria?: {
    id: number;
    name: string;
    targetScore?: number;
    subCriteria?: {
      id: number;
      title: string;
      type: string;
      maxScore?: number | null;
      allowComment?: boolean;
      sortOrder: number;
      /** ตัวเลือกคะแนน (feature 1) */
      options?: SubCriteriaOption[];
    }[];
  } | null;
  isActive: boolean;
  roundsCount: number;
  canDelete?: boolean;
  hasOpenOrClosedRounds?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NestedSubCriteriaItem {
  id?: number;
  title: string;
  type: 'SCORED' | 'TEXT';
  maxScore?: number | null;
  allowComment?: boolean;
  sortOrder?: number;
  /** ตัวเลือกคะแนน (feature 1) — ต้องแนบไปด้วยเมื่อคัดลอกเกณฑ์ */
  options?: SubCriteriaOptionInput[];
}

export interface NestedCriteriaPayload {
  name?: string;
  targetScore?: number;
  subCriteria: NestedSubCriteriaItem[];
}

export interface CreateScholarshipTypePayload {
  name: string;
  description?: string;
  defaultCriteriaId?: number;
  criteria?: NestedCriteriaPayload;
}

export interface UpdateScholarshipTypePayload {
  name?: string;
  description?: string;
  defaultCriteriaId?: number | null;
  isActive?: boolean;
  criteria?: NestedCriteriaPayload;
}
