export type UserRole = 'ADMIN' | 'EVALUATOR';

export interface UserItem {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  isActive: boolean;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UsersCounts {
  totalAll: number;
  active: number;
  inactive: number;
  evaluator: number;
  admin: number;
}

export interface UsersListResponse {
  data: UserItem[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    counts: UsersCounts;
  };
}

export interface QueryUsersParams {
  page?: number;
  limit?: number;
  search?: string;
  role?: UserRole;
  isActive?: boolean;
}

export interface CreateUserPayload {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  expiresAt?: string | null;
}

export interface UpdateUserPayload {
  name?: string;
  role?: UserRole;
  isActive?: boolean;
  password?: string;
  expiresAt?: string | null;
}

export interface UserImportPreviewRow {
  rowNumber: number;
  name: string;
  email: string;
  passwordLength: number;
  isValid: boolean;
  errors: string[];
}

export interface UserImportPreviewResponse {
  previewToken: string;
  fileName: string;
  summary: {
    totalRows: number;
    validRows: number;
    invalidRows: number;
  };
  rows: UserImportPreviewRow[];
}

export interface ConfirmUserImportPayload {
  previewToken: string;
  defaultRole?: UserRole;
}

export interface ConfirmUserImportResponse {
  importedCount: number;
  users: UserItem[];
}
