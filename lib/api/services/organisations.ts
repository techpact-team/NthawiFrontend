import type { components } from '@/docs/contracts/v1/api-types'
import { getApiClient } from '@/lib/api/client'
import type {
  AuditLogEntry,
  Membership,
  OnboardingStep,
  Organisation,
  OrganisationPatch,
  Plan,
  PlanId,
} from '@/lib/domain/types'
import { mapMembership } from './auth'

type PlanResponse = components['schemas']['PlanResponse']
type WorkspaceDetailResponse = components['schemas']['WorkspaceDetailResponse']
type AuditLogResponse = components['schemas']['AuditLogResponse']

export function mapPlan(plan: PlanResponse): Plan {
  return {
    id: plan.id as PlanId,
    name: plan.name,
    minEmployees: plan.minEmployees,
    maxEmployees: plan.maxEmployees,
    monthlyPrice: plan.monthlyPrice,
  }
}

export function mapOrganisation(detail: WorkspaceDetailResponse): Organisation {
  return {
    id: detail.id,
    slug: detail.slug,
    name: detail.name,
    registrationMode: detail.registrationMode,
    attendanceSecurity: detail.attendanceSecurity,
    industry: detail.industry ?? detail.businessType ?? undefined,
    timezone: detail.timezone,
    country: detail.country,
    contactEmail: detail.contactEmail,
    contactPhone: detail.contactPhone ?? undefined,
    createdAt: detail.createdAt,
    onboardingStep: detail.onboardingStep,
    settings: {
      pinLength: detail.settings.pinLength,
      allowPinEntry: detail.settings.allowPinEntry,
      minGpsAccuracyMeters: detail.settings.minGpsAccuracyMeters,
      notifyLateArrivals: detail.settings.notifyLateArrivals,
      notifyMissedCheckouts: detail.settings.notifyMissedCheckouts,
      notifyCorrectionRequests: detail.settings.notifyCorrectionRequests,
      dailySummaryEmail: detail.settings.dailySummaryEmail,
    },
  }
}

export function mapAuditLog(entry: AuditLogResponse): AuditLogEntry {
  return {
    id: entry.id,
    organisationId: entry.organisationId,
    actorUserId: entry.actorUserId,
    action: entry.action,
    resourceId: entry.resourceId,
    createdAt: entry.createdAt,
  }
}

export const organisationsService = {
  async listPlans(): Promise<Plan[]> {
    const plans = await getApiClient().request('/plans', 'get', {})
    return plans.map(mapPlan)
  },

  async listOrganisations(): Promise<Membership[]> {
    const memberships = await getApiClient().request('/organisations', 'get', {})
    return memberships.map(mapMembership)
  },

  async createOrganisation(name: string): Promise<Organisation> {
    const created = await getApiClient().request('/organisations', 'post', {
      body: { name: name.trim() },
    })
    return organisationsService.getOrganisation(created.slug)
  },

  async getOrganisation(org: string): Promise<Organisation> {
    const detail = await getApiClient().request('/organisations/{org}', 'get', {
      pathParams: { org },
    })
    return mapOrganisation(detail)
  },

  async getOnboarding(org: string): Promise<Organisation> {
    const detail = await getApiClient().request('/organisations/{org}/onboarding', 'get', {
      pathParams: { org },
    })
    return mapOrganisation(detail)
  },

  async updateOrganisation(org: string, patch: OrganisationPatch): Promise<Organisation> {
    const body: components['schemas']['EditOrg'] = {}
    if (patch.name !== undefined) body.name = patch.name.trim()
    if (patch.industry !== undefined) body.industry = patch.industry.trim()
    if (patch.contactEmail !== undefined) body.contactEmail = patch.contactEmail.trim().toLowerCase()
    if (patch.contactPhone !== undefined) body.contactPhone = patch.contactPhone.trim()
    if (patch.timezone !== undefined) body.timezone = patch.timezone.trim()

    const detail = await getApiClient().request('/organisations/{org}', 'patch', {
      pathParams: { org },
      body,
    })
    return mapOrganisation(detail)
  },

  async setOnboardingStep(org: string, step: OnboardingStep): Promise<Organisation> {
    const detail = await getApiClient().request('/organisations/{org}/onboarding', 'patch', {
      pathParams: { org },
      body: { step },
    })
    return mapOrganisation(detail)
  },

  async listAuditLogs(org: string): Promise<AuditLogEntry[]> {
    const rows = await getApiClient().request('/organisations/{org}/audit-logs', 'get', {
      pathParams: { org },
    })
    return rows.map(mapAuditLog)
  },
}
