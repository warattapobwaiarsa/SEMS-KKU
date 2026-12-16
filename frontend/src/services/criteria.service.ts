import { apiClient } from '@/lib/api-client';
import { CriteriaDetail, CreateCriteriaPayload, UpdateCriteriaPayload, ApiResponse } from '@/types/criteria';

export async function fetchCriteriaList(query?: { page?: number; limit?: number; search?: string; status?: string }): Promise<ApiResponse<CriteriaDetail[]>> {
  const params = new URLSearchParams();
  if (query?.page) params.append('page', query.page.toString());
  if (query?.limit) params.append('limit', query.limit.toString());
  if (query?.search) params.append('search', query.search);
  if (query?.status) params.append('status', query.status);

  const queryStr = params.toString() ? `?${params.toString()}` : '';
  return apiClient<ApiResponse<CriteriaDetail[]>>(`/criteria${queryStr}`, {
    cache: 'no-store',
  });
}

const ALL_CRITERIA_PAGE_SIZE = 200;

/** โหลดเกณฑ์ทั้งหมด (ทุกหน้า) สำหรับ dropdown — กันข้อมูลถูกตัดที่ limit 100 */
export async function fetchAllCriteria(): Promise<CriteriaDetail[]> {
  const all: CriteriaDetail[] = [];
  let page = 1;
  let totalPages = 1;

  do {
    const res = await fetchCriteriaList({ page, limit: ALL_CRITERIA_PAGE_SIZE });
    all.push(...res.data);
    totalPages = res.meta?.totalPages ?? 1;
    page += 1;
  } while (page <= totalPages);

  return all;
}

export async function fetchCriteriaById(id: number): Promise<ApiResponse<CriteriaDetail>> {
  return apiClient<ApiResponse<CriteriaDetail>>(`/criteria/${id}`, {
    cache: 'no-store',
  });
}

export async function createCriteria(payload: CreateCriteriaPayload): Promise<ApiResponse<CriteriaDetail>> {
  return apiClient<ApiResponse<CriteriaDetail>>('/criteria', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateCriteria(id: number, payload: UpdateCriteriaPayload): Promise<ApiResponse<CriteriaDetail>> {
  return apiClient<ApiResponse<CriteriaDetail>>(`/criteria/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function deleteCriteria(id: number): Promise<ApiResponse<CriteriaDetail>> {
  return apiClient<ApiResponse<CriteriaDetail>>(`/criteria/${id}`, {
    method: 'DELETE',
  });
}
