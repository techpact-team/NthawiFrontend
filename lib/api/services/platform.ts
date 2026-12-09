import type { components } from '@/docs/contracts/v1/api-types'
import { getApiClient } from '@/lib/api/client'
import type {
  ID,
  ISODateTime,
  Payment,
  PlanId,
  PlatformAdmin,
  PlatformAdminInvitation,
  PlatformAdminStatus,
  PlatformAuthAudit,
  PlatformHealth,
  PlatformMailStatus,
  Tenant,
  TenantStatus,
} from '@/lib/domain/types'
import { mapPayment } from './operations'

type PlatformOrganisationResponse = components['schemas']['PlatformOrganisationResponse']
type PlatformHealthResponse = components['schemas']['PlatformHealthResponse']

export function mapTenant(org: PlatformOrganisationResponse): Tenant {
  return {
    id: org.id,
    slug: org.slug,
    name: org.name,
    contactEmail: org.contactEmail,
    registeredAt: org.registeredAt,
    planId: org.planId as PlanId,
    employeeCount: org.employeeCount,
    status: org.status as TenantStatus,
    trialEndsAt: org.trialEndsAt,
  }
}

export function mapPlatformHealth(health: PlatformHealthResponse): PlatformHealth {
  return {
    checkedAt: health.checkedAt,
    services: health.services.map((service) => ({
      id: service.id,
      name: service.name,
      state: service.state,
    })),
  }
}

export const platformService = {
  async listTenants(): Promise<Tenant[]> {
    const rows = await getApiClient().request('/platform/organisations', 'get', {})
    return rows.map(mapTenant)
  },

  async updateTenant(
    id: ID,
    patch: { status?: TenantStatus; planId?: PlanId; trialEndsAt?: ISODateTime },
  ): Promise<Tenant> {
    const row = await getApiClient().request('/platform/organisations/{id}', 'patch', {
      pathParams: { id },
      body: {
        ...(patch.status ? { status: patch.status } : {}),
        ...(patch.planId ? { planId: patch.planId } : {}),
        ...(patch.trialEndsAt ? { trialEndsAt: patch.trialEndsAt } : {}),
      },
    })
    return mapTenant(row)
  },

  async listAllPayments(): Promise<Payment[]> {
    const rows = await getApiClient().request('/platform/payments', 'get', {})
    return rows.map(mapPayment)
  },

  async reviewPayment(id: ID, decision: 'confirmed' | 'rejected'): Promise<Payment> {
    const row = await getApiClient().request('/platform/payments/{id}/review', 'post', {
      pathParams: { id },
      body: { decision },
    })
    return mapPayment(row)
  },

  async getPlatformHealth(): Promise<PlatformHealth> {
    const health = await getApiClient().request('/platform/health', 'get', {})
    return mapPlatformHealth(health)
  },

  async listAdmins(): Promise<PlatformAdmin[]> {
    return getApiClient().request('/platform/admins', 'get', {})
  },

  async updateAdminStatus(
    id: ID,
    status: Extract<PlatformAdminStatus, 'ACTIVE' | 'SUSPENDED' | 'REVOKED'>,
  ): Promise<PlatformAdmin> {
    return getApiClient().request('/platform/admins/{id}/status', 'patch', {
      pathParams: { id },
      body: { status },
    })
  },

  async revokeAdminSessions(id: ID): Promise<void> {
    await getApiClient().request('/platform/admins/{id}/revoke-sessions', 'post', {
      pathParams: { id },
    })
  },

  async listAdminInvitations(): Promise<PlatformAdminInvitation[]> {
    return getApiClient().request('/platform/admins/invitations', 'get', {})
  },

  async inviteAdmin(input: { email: string; fullName: string }): Promise<PlatformAdminInvitation> {
    return getApiClient().request('/platform/admins/invitations', 'post', {
      body: {
        email: input.email.trim().toLowerCase(),
        fullName: input.fullName.trim(),
      },
    })
  },

  async resendAdminInvitation(id: ID): Promise<PlatformAdminInvitation> {
    return getApiClient().request('/platform/admins/invitations/{id}/resend', 'post', {
      pathParams: { id },
    })
  },

  async revokeAdminInvitation(id: ID): Promise<void> {
    await getApiClient().request('/platform/admins/invitations/{id}', 'delete', {
      pathParams: { id },
    })
  },

  async listAuditLogs(): Promise<PlatformAuthAudit[]> {
    return getApiClient().request('/platform/audit-logs', 'get', {})
  },

  async getMailStatus(): Promise<PlatformMailStatus> {
    return getApiClient().request('/platform/mail/status', 'get', {})
  },
}
