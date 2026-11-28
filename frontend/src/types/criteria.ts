export type SubCriteriaType = 'SCORED' | 'TEXT';
export type RoundStatus = 'DRAFT' | 'OPEN' | 'CLOSED';

export interface SubCriteriaOption {
  id?: number;
  subCriteriaId?: number;
  label: string;
  score: number;
  sortOrder?: number;
}

export interface SubCriteriaOptionInput {
  label: string;
  score: number;
}

export interface SubCriteria {
  id?: number;
  criteriaId?: number;
  sortOrder: number;
  title: string;
  type: SubCriteriaType;
  maxScore?: number | null;
  allowComment?: boolean;
  options?: SubCriteriaOption[];
}

export interface RoundUsageItem {
  id: number;
  name: string;
  status: RoundStatus;
}

export interface CriteriaDetail {
  id: number;
  name: string;
  targetScore: number;
  isLocked: boolean;
  totalScore: number;
  usedByRounds: RoundUsageItem[];
  subCriteria: SubCriteria[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateCriteriaPayload {
  name: string;
  targetScore?: number;
  subCriteria: {
    sortOrder: number;
    title: string;
    type: SubCriteriaType;
    maxScore?: number;
    allowComment?: boolean;
    options?: SubCriteriaOptionInput[];
  }[];
}

export interface UpdateCriteriaPayload {
  name: string;
  targetScore?: number;
  subCriteria: {
    id?: number;
    sortOrder: number;
    title: string;
    type: SubCriteriaType;
    maxScore?: number;
    allowComment?: boolean;
    options?: SubCriteriaOptionInput[];
  }[];
}

export interface ApiResponse<T> {
  success: boolean;
  statusCode: number;
  data: T;
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    statusCounts?: {
      total: number;
      unlocked: number;
      locked: number;
    };
  };
  errorCode?: string;
  message?: string;
  params?: Record<string, unknown>;
}
