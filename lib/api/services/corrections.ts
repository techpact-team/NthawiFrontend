import type { components } from '@/docs/contracts/v1/api-types'
import { getApiClient } from '@/lib/api/client'
import type { CorrectionInput, CorrectionRequest, CorrectionType, ID } from '@/lib/domain/types'

type CorrectionResponse = components['schemas']['CorrectionResponse']

export function mapCorrection(correction: CorrectionResponse): CorrectionRequest {
  return {
    id: correction.id,
    organisationId: correction.organisationId,
    employeeId: correction.employeeId,
    workplaceId: correction.workplaceId,
    requestedBy: correction.requestedBy,
    date: correction.date,
    type: correction.type as CorrectionType,
    proposedCheckIn: correction.proposedCheckIn,
    proposedCheckOut: correction.proposedCheckOut,
    reason: correction.reason,
    status: correction.status,
    submittedAt: correction.submittedAt,
    originalCheckInAt: correction.originalCheckInAt,
    originalCheckOutAt: correction.originalCheckOutAt,
    history: correction.history.map((item) => ({
      action: item.action as 'submitted' | 'approved' | 'rejected',
      at: item.at,
      actorName: item.actorName,
      note: item.note ?? undefined,
    })),
  }
}

export const correctionsService = {
  async listCorrections(org: string): Promise<CorrectionRequest[]> {
    const rows = await getApiClient().request('/organisations/{org}/corrections', 'get', {
      pathParams: { org },
    })
    return rows.map(mapCorrection)
  },

  async listMyCorrections(org: string): Promise<CorrectionRequest[]> {
    const rows = await getApiClient().request('/organisations/{org}/corrections/me', 'get', {
      pathParams: { org },
    })
    return rows.map(mapCorrection)
  },

  async createCorrection(org: string, input: CorrectionInput): Promise<CorrectionRequest> {
    const supportingInfo = input.supportingInfo?.trim()
    const clientRequestId = input.clientRequestId?.trim()
    const row = await getApiClient().request('/organisations/{org}/corrections', 'post', {
      pathParams: { org },
      ...(clientRequestId ? { headers: { 'Idempotency-Key': clientRequestId } } : {}),
      body: {
        date: input.date,
        type: input.type,
        reason: input.reason.trim(),
        ...(supportingInfo ? { supportingInfo } : {}),
        ...(input.proposedCheckIn ? { proposedCheckIn: input.proposedCheckIn } : {}),
        ...(input.proposedCheckOut ? { proposedCheckOut: input.proposedCheckOut } : {}),
        ...(clientRequestId ? { clientRequestId } : {}),
      },
    })
    return mapCorrection(row)
  },

  async reviewCorrection(
    org: string,
    id: ID,
    review: { decision: 'approved' | 'rejected'; note?: string },
  ): Promise<CorrectionRequest> {
    const note = review.note?.trim()
    const row = await getApiClient().request(
      '/organisations/{org}/corrections/{id}/review',
      'post',
      {
        pathParams: { org, id },
        body: {
          decision: review.decision,
          ...(note ? { note } : {}),
        },
      },
    )
    return mapCorrection(row)
  },
}
