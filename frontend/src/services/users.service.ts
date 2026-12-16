import { apiClient } from '@/lib/api-client';
import { config } from '@/lib/config';
import type {
  ConfirmUserImportPayload,
  ConfirmUserImportResponse,
  CreateUserPayload,
  QueryUsersParams,
  UpdateUserPayload,
  UserImportPreviewResponse,
  UserItem,
  UsersListResponse,
} from '@/types/users';

export async function fetchUsers(
  params: QueryUsersParams = {},
): Promise<UsersListResponse> {
  const searchParams = new URLSearchParams();
  if (params.page) searchParams.set('page', String(params.page));
  if (params.limit) searchParams.set('limit', String(params.limit));
  if (params.search) searchParams.set('search', params.search);
  if (params.role) searchParams.set('role', params.role);
  if (params.isActive !== undefined) {
    searchParams.set('isActive', String(params.isActive));
  }

  const query = searchParams.toString();
  return apiClient<UsersListResponse>(`/users${query ? `?${query}` : ''}`);
}

export async function createUser(payload: CreateUserPayload): Promise<UserItem> {
  const res = await apiClient<{ data: UserItem }>('/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.data;
}

export async function updateUser(
  id: number,
  payload: UpdateUserPayload,
): Promise<UserItem> {
  const res = await apiClient<{ data: UserItem }>(`/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return res.data;
}

export async function previewUserExcel(
  file: File,
): Promise<UserImportPreviewResponse> {
  const formData = new FormData();
  formData.append('file', file);

  const res = await apiClient<{ data: UserImportPreviewResponse }>(
    '/users/import/preview',
    {
      method: 'POST',
      body: formData,
    },
  );
  return res.data;
}

export async function confirmUserImport(
  payload: ConfirmUserImportPayload,
): Promise<ConfirmUserImportResponse> {
  const res = await apiClient<{ data: ConfirmUserImportResponse }>(
    '/users/import/confirm',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function downloadUserImportTemplate(): Promise<void> {
  const url = `${config.apiUrl}/users/import/template`;
  const res = await fetch(url, {
    method: 'GET',
    credentials: 'include',
    headers: {
      'X-Requested-With': 'XMLHttpRequest',
    },
  });
  if (!res.ok) {
    throw new Error('ไม่สามารถดาวน์โหลดไฟล์ตัวอย่างได้');
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = 'users-import-template.xlsx';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}
