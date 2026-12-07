import { apiClient, ApiError } from '@/lib/api-client';
import { config } from '@/lib/config';
import { formatErrorMessage } from '@/lib/error-messages';
import { getAdminId } from '@/lib/mock-evaluator';
import type {
  EvaluationResultsQuery,
  RoundEvaluationResultsData,
  ApiResponse,
  ApplicantEvaluationResultsResponse,
} from '@/types/evaluation-results';

/**
 * ดึงผลการประเมินและการจัดอันดับของรอบทุนสำหรับ Admin [FR-SCR-01..05]
 */
export async function fetchRoundEvaluationResults(
  roundId: number,
  query: EvaluationResultsQuery = {},
): Promise<ApiResponse<RoundEvaluationResultsData>> {
  const params = new URLSearchParams();
  if (query.page) params.set('page', String(query.page));
  if (query.limit) params.set('limit', String(query.limit));
  if (query.search) params.set('search', query.search);
  if (query.faculty) params.set('faculty', query.faculty);
  if (query.status) params.set('status', query.status);

  const endpoint = `/scholarship-rounds/${roundId}/evaluation-results${
    params.toString() ? `?${params.toString()}` : ''
  }`;

  return apiClient<ApiResponse<RoundEvaluationResultsData>>(endpoint, {
    method: 'GET',
    headers: {
      'X-User-Id': getAdminId(),
    },
  });
}

/**
 * ดึงรายละเอียดผลคะแนนรายบุคคล แยกตามกรรมการแต่ละท่าน [FR-SCR-06]
 */
export async function fetchApplicantEvaluationResults(
  applicantId: number,
): Promise<ApplicantEvaluationResultsResponse> {
  const endpoint = `/applicants/${applicantId}/evaluation-results`;

  const res = await apiClient<ApiResponse<ApplicantEvaluationResultsResponse> | ApplicantEvaluationResultsResponse>(
    endpoint,
    {
      method: 'GET',
      headers: {
        'X-User-Id': getAdminId(),
      },
    },
  );

  if ('data' in res && res.data) {
    return res.data;
  }
  return res as ApplicantEvaluationResultsResponse;
}

/**
 * ส่งออกคะแนนดิบการประเมินของรอบทุนที่ปิดแล้วเป็นไฟล์ Excel (.xlsx)
 */
export async function exportRoundRawScoresExcel(
  roundId: number,
  faculty?: string,
): Promise<void> {
  const params = new URLSearchParams();
  if (faculty && faculty.trim() !== '') {
    params.set('faculty', faculty.trim());
  }

  const queryStr = params.toString();
  const url = `${config.apiUrl}/scholarship-rounds/${roundId}/evaluation-results/export-raw${
    queryStr ? `?${queryStr}` : ''
  }`;

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'GET',
      headers: {
        'X-User-Id': getAdminId(),
        'X-Requested-With': 'XMLHttpRequest',
      },
    });
  } catch (networkError) {
    const message =
      networkError instanceof Error ? networkError.message : 'Failed to fetch';
    throw new ApiError(
      `ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ Backend ได้ (${message})`,
      0,
      'NETWORK_ERROR',
    );
  }

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    const message = formatErrorMessage(
      errorData.errorCode,
      errorData.params,
      errorData.message || `ไม่สามารถส่งออกไฟล์ได้ (HTTP ${res.status})`,
    );
    throw new ApiError(message, res.status, errorData.errorCode, errorData.params);
  }

  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition');
  let filename = `raw-scores-round-${roundId}.xlsx`;
  if (disposition) {
    const match = disposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';\n]+)["']?/i);
    if (match?.[1]) {
      filename = decodeURIComponent(match[1]);
    }
  }

  const objectUrl = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  window.URL.revokeObjectURL(objectUrl);
  document.body.removeChild(anchor);
}
