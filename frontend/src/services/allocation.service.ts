/**
 * Service สำหรับการจัดสรรทุนการศึกษา (Scholarship Allocation Service)
 * [Scope 1.3.2.9] [Scope 1.3.2.10]
 */
import { apiClient } from '@/lib/api-client';
import type {
  AllocationAmountOption,
  AllocationSummaryData,
  SaveAllocationItemPayload,
} from '@/types/allocation';

export async function fetchAllocationSummary(
  roundId: number,
): Promise<{ success: boolean; data: AllocationSummaryData }> {
  return apiClient<{ success: boolean; data: AllocationSummaryData }>(
    `/scholarship-rounds/${roundId}/allocation`,
    { method: 'GET' },
  );
}

export async function updateAllocationAmountOptions(
  roundId: number,
  options: AllocationAmountOption[],
): Promise<{ success: boolean; data: AllocationSummaryData }> {
  return apiClient<{ success: boolean; data: AllocationSummaryData }>(
    `/scholarship-rounds/${roundId}/allocation/options`,
    {
      method: 'PUT',
      body: JSON.stringify({
        options: options.map((opt, idx) => ({
          amount: opt.amount,
          sortOrder: idx + 1,
        })),
      }),
    },
  );
}

export async function setRoundBudget(
  roundId: number,
  totalBudget: number,
): Promise<{ success: boolean; data: AllocationSummaryData }> {
  return apiClient<{ success: boolean; data: AllocationSummaryData }>(
    `/scholarship-rounds/${roundId}/allocation/budget`,
    {
      method: 'POST',
      body: JSON.stringify({ totalBudget }),
    },
  );
}

export async function updateRoundQuota(
  roundId: number,
  payload: { totalBudget?: number; maxRecipients?: number },
): Promise<{ success: boolean; data: AllocationSummaryData }> {
  return apiClient<{ success: boolean; data: AllocationSummaryData }>(
    `/scholarship-rounds/${roundId}/allocation/quota`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
  );
}

export async function saveAllocations(
  roundId: number,
  items: SaveAllocationItemPayload[],
): Promise<{ success: boolean; data: AllocationSummaryData }> {
  return apiClient<{ success: boolean; data: AllocationSummaryData }>(
    `/scholarship-rounds/${roundId}/allocation/items`,
    {
      method: 'PUT',
      body: JSON.stringify({ allocations: items }),
    },
  );
}

export async function finalizeAllocation(
  roundId: number,
): Promise<{ success: boolean; data: AllocationSummaryData }> {
  return apiClient<{ success: boolean; data: AllocationSummaryData }>(
    `/scholarship-rounds/${roundId}/allocation/finalize`,
    {
      method: 'POST',
    },
  );
}

export async function reopenAllocation(
  roundId: number,
): Promise<{ success: boolean; data: AllocationSummaryData }> {
  return apiClient<{ success: boolean; data: AllocationSummaryData }>(
    `/scholarship-rounds/${roundId}/allocation/reopen`,
    {
      method: 'POST',
    },
  );
}

export async function revealApplicantCitizenId(
  applicantId: number,
): Promise<{ success: boolean; citizenId: string }> {
  return apiClient<{ success: boolean; citizenId: string }>(
    `/applicants/${applicantId}/reveal-citizen-id`,
    {
      method: 'POST',
    },
  );
}
