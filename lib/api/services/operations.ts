import type { components } from '@/docs/contracts/v1/api-types'
import { getApiClient } from '@/lib/api/client'
import type {
  AppNotification,
  ID,
  NotificationKind,
  Payment,
  PaymentMethod,
  PlanId,
  Subscription,
} from '@/lib/domain/types'

type NotificationResponse = components['schemas']['NotificationResponse']
type SubscriptionResponse = components['schemas']['SubscriptionResponse']
type PaymentResponse = components['schemas']['PaymentResponse']

function inferNotificationKind(kind: string): NotificationKind {
  if (kind.includes('late')) return 'late_arrival'
  if (kind.includes('missing_checkout')) return 'missed_checkout'
  if (kind.includes('correction')) return 'correction_request'
  if (kind.includes('payment') || kind.includes('subscription')) return 'subscription'
  return 'unverified_attempt'
}

function inferNotificationTarget(kind: string): string | undefined {
  if (kind.startsWith('correction.')) return 'attendance/corrections'
  if (kind.startsWith('attendance.')) return 'attendance/live'
  if (kind.startsWith('payment.') || kind.startsWith('subscription.')) return 'subscription'
  if (kind.startsWith('employee.')) return 'employees'
  return undefined
}

export function mapNotification(item: NotificationResponse): AppNotification {
  return {
    id: item.id,
    organisationId: item.organisationId,
    kind: inferNotificationKind(item.kind),
    title: item.title,
    body: item.body,
    createdAt: item.createdAt,
    readAt: item.readAt,
    target: item.correctionId
      ? `attendance/corrections?request=${encodeURIComponent(item.correctionId)}`
      : inferNotificationTarget(item.kind),
    workplaceId: item.workplaceId ?? undefined,
  }
}

export function mapSubscription(sub: SubscriptionResponse): Subscription {
  return {
    organisationId: sub.organisationId,
    planId: sub.planId as PlanId,
    status: sub.status,
    trialEndsAt: sub.trialEndsAt,
    currentPeriodEnd: sub.currentPeriodEnd,
    activeEmployees: sub.activeEmployees,
    // Read only what the server states; never infer the pilot on the client.
    employeeLimitEnforced:
      'employeeLimitEnforced' in sub && typeof sub.employeeLimitEnforced === 'boolean'
        ? sub.employeeLimitEnforced
        : null,
  }
}

export function mapPayment(payment: PaymentResponse): Payment {
  return {
    id: payment.id,
    organisationId: payment.organisationId,
    organisationName: payment.organisationName,
    planId: payment.planId as PlanId,
    amount: payment.amount,
    method: payment.method,
    reference: payment.reference,
    status: payment.status,
    submittedAt: payment.submittedAt,
    reviewedAt: payment.reviewedAt,
  }
}

export const operationsService = {
  async listNotifications(org: string): Promise<AppNotification[]> {
    const rows = await getApiClient().request('/organisations/{org}/notifications', 'get', {
      pathParams: { org },
    })
    return rows.map(mapNotification)
  },

  async markNotificationsRead(org: string, ids: ID[] | 'all'): Promise<void> {
    await getApiClient().request('/organisations/{org}/notifications/read', 'post', {
      pathParams: { org },
      body: { ids },
    })
  },

  async getSubscription(org: string): Promise<Subscription> {
    const sub = await getApiClient().request('/organisations/{org}/subscription', 'get', {
      pathParams: { org },
    })
    return mapSubscription(sub)
  },

  async listPayments(org: string): Promise<Payment[]> {
    const rows = await getApiClient().request('/organisations/{org}/payments', 'get', {
      pathParams: { org },
    })
    return rows.map(mapPayment)
  },

  async submitPayment(
    org: string,
    input: { planId: PlanId; method: PaymentMethod; reference: string },
  ): Promise<Payment> {
    const row = await getApiClient().request('/organisations/{org}/payments', 'post', {
      pathParams: { org },
      body: {
        planId: input.planId,
        method: input.method,
        reference: input.reference.trim(),
      },
    })
    return mapPayment(row)
  },
}
