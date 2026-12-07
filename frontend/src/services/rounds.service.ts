import { apiClient } from '@/lib/api-client';
import { getAdminId } from '@/lib/mock-evaluator';
import { ApiResponse } from '@/types/criteria';
import {
  ScholarshipRoundListItem,
  ScholarshipRoundDetail,
  RoundListResponse,
  CreateRoundPayload,
  UpdateRoundPayload,
  OpenReadinessCheck,
  CloseStatusCheck,
} from '@/types/rounds';

export async function fetchRoundsList(query?: {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
}): Promise<RoundListResponse> {
  const params = new URLSearchParams();
  if (query?.page) params.append('page', query.page.toString());
  if (query?.limit) params.append('limit', query.limit.toString());
  if (query?.search) params.append('search', query.search);
  if (query?.status) params.append('status', query.status);

  const queryStr = params.toString() ? `?${params.toString()}` : '';
  return apiClient<RoundListResponse>(`/scholarship-rounds${queryStr}`, {
    cache: 'no-store',
  });
}

export async function fetchRoundById(id: number): Promise<ApiResponse<ScholarshipRoundDetail>> {
  return apiClient<ApiResponse<ScholarshipRoundDetail>>(`/scholarship-rounds/${id}`, {
    cache: 'no-store',
  });
}

export async function createRound(payload: CreateRoundPayload): Promise<ApiResponse<ScholarshipRoundListItem>> {
  return apiClient<ApiResponse<ScholarshipRoundListItem>>('/scholarship-rounds', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateRound(id: number, payload: UpdateRoundPayload): Promise<ApiResponse<ScholarshipRoundDetail>> {
  return apiClient<ApiResponse<ScholarshipRoundDetail>>(`/scholarship-rounds/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function linkRoundCriteria(id: number, criteriaId: number | null): Promise<ApiResponse<ScholarshipRoundDetail>> {
  return apiClient<ApiResponse<ScholarshipRoundDetail>>(`/scholarship-rounds/${id}/criteria`, {
    method: 'PATCH',
    body: JSON.stringify({ criteriaId }),
  });
}

export interface UpdateRoundCriteriaOptionsPayload {
  subCriteria: {
    id: number;
    options?: { label: string; score: number }[];
  }[];
}

/** แก้ไขตัวเลือกคะแนนของเกณฑ์ที่ผูกกับรอบ (DRAFT) — อาจ clone เกณฑ์เฉพาะรอบ */
export async function updateRoundCriteriaOptions(
  id: number,
  payload: UpdateRoundCriteriaOptionsPayload,
): Promise<ApiResponse<ScholarshipRoundDetail>> {
  return apiClient<ApiResponse<ScholarshipRoundDetail>>(
    `/scholarship-rounds/${id}/criteria/options`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export async function checkOpenReadiness(id: number): Promise<ApiResponse<OpenReadinessCheck>> {
  return apiClient<ApiResponse<OpenReadinessCheck>>(`/scholarship-rounds/${id}/open-check`, {
    cache: 'no-store',
  });
}

export async function openRound(id: number): Promise<ApiResponse<ScholarshipRoundDetail>> {
  return apiClient<ApiResponse<ScholarshipRoundDetail>>(`/scholarship-rounds/${id}/open`, {
    method: 'POST',
  });
}

export async function checkCloseStatus(id: number): Promise<ApiResponse<CloseStatusCheck>> {
  return apiClient<ApiResponse<CloseStatusCheck>>(`/scholarship-rounds/${id}/close-check`, {
    cache: 'no-store',
  });
}

export async function closeRound(
  id: number,
  payload: { acknowledged?: boolean; acknowledgedCount?: number },
): Promise<ApiResponse<ScholarshipRoundDetail>> {
  return apiClient<ApiResponse<ScholarshipRoundDetail>>(`/scholarship-rounds/${id}/close`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function reopenRound(
  id: number,
  payload: { reason: string },
): Promise<ApiResponse<ScholarshipRoundDetail>> {
  return apiClient<ApiResponse<ScholarshipRoundDetail>>(`/scholarship-rounds/${id}/reopen`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function assignRoundEvaluators(
  id: number,
  evaluatorIds: number[],
): Promise<ApiResponse<ScholarshipRoundDetail>> {
  return apiClient<ApiResponse<ScholarshipRoundDetail>>(
    `/scholarship-rounds/${id}/evaluators`,
    {
      method: 'PUT',
      headers: {
        'X-User-Id': getAdminId(),
      },
      body: JSON.stringify({ evaluatorIds }),
    },
  );
}

export async function deleteRound(id: number): Promise<{ success: boolean; message: string }> {
  return apiClient<{ success: boolean; message: string }>(`/scholarship-rounds/${id}`, {
    method: 'DELETE',
    headers: {
      'X-User-Id': getAdminId(),
    },
  });
}
