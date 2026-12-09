import type { components } from '@/docs/contracts/v1/api-types'
import { getApiClient } from '@/lib/api/client'
import { ApiHttpError } from '@/lib/api/errors'
import type {
  Invitation,
  Membership,
  PlatformAdminActivated,
  PlatformAdminEnrolment,
  PlatformAdminInvitationPreview,
  RegistrationInput,
  Session,
  User,
} from '@/lib/domain/types'

type AuthDescriptionResponse = components['schemas']['AuthDescriptionResponse']
type SafeUserResponse = components['schemas']['SafeUserResponse']
type MembershipResponse = components['schemas']['MembershipResponse']
type InvitationPreviewResponse = components['schemas']['InvitationPreviewResponse']

export function mapSafeUser(user: SafeUserResponse): User {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone ?? undefined,
  }
}

export function mapMembership(membership: MembershipResponse): Membership {
  return {
    organisationId: membership.organisationId,
    organisationSlug: membership.organisationSlug,
    organisationName: membership.organisationName,
    role: membership.role,
    employeeId: membership.employeeId,
    workplaceIds: membership.workplaceIds,
  }
}

export function mapSession(description: AuthDescriptionResponse): Session {
  return {
    user: mapSafeUser(description.user),
    platformAdmin: description.platformAdmin,
    memberships: description.memberships.map(mapMembership),
  }
}

export function mapInvitation(preview: InvitationPreviewResponse): Invitation {
  return {
    organisationName: preview.organisationName,
    email: preview.email,
    fullName: preview.fullName,
    role: preview.role,
    attendanceSetupPending: preview.attendanceSetupPending,
  }
}

export const authService = {
  async getSession(): Promise<Session | null> {
    try {
      if (isAdminPage()) {
        const user = await getApiClient().request('/platform/auth/me', 'get', {})
        return { user: mapSafeUser(user), memberships: [], platformAdmin: true }
      }
      const description = await getApiClient().request('/auth/me', 'get', {})
      return mapSession(description)
    } catch (error) {
      if (
        error instanceof ApiHttpError &&
        (error.status === 401 || error.code === 'UNAUTHENTICATED')
      ) {
        return null
      }
      throw error
    }
  },

  async signIn(input: { email: string; password: string; otp?: string }): Promise<Session> {
    const otp = input.otp?.trim()
    if (isAdminPage()) {
      if (!otp) throw new ApiHttpError('UNAUTHENTICATED', 401, 'Authenticator code required.')
      const user = await getApiClient().request('/platform/auth/login', 'post', {
        body: { email: input.email.trim().toLowerCase(), password: input.password, otp },
      })
      return { user: mapSafeUser(user), memberships: [], platformAdmin: true }
    }
    const description = await getApiClient().request('/auth/login', 'post', {
      body: {
        email: input.email.trim().toLowerCase(),
        password: input.password,
      },
    })
    return mapSession(description)
  },

  async signOut(): Promise<void> {
    await getApiClient().request(isAdminPage() ? '/platform/auth/logout' : '/auth/logout', 'post', {})
  },

  async register(input: RegistrationInput): Promise<void> {
    const organisationName = input.organisationName?.trim()
    await getApiClient().request('/auth/register', 'post', {
      body: {
        email: input.email.trim().toLowerCase(),
        fullName: input.fullName.trim(),
        password: input.password,
        ...(organisationName ? { organisationName } : {}),
      },
    })
  },

  async verifyEmail(input: { token: string; password: string }): Promise<void> {
    await getApiClient().request('/auth/verify-email', 'post', {
      body: {
        token: input.token.trim(),
        password: input.password,
      },
    })
  },

  async forgotPassword(input: { email: string }): Promise<void> {
    await getApiClient().request('/auth/forgot-password', 'post', {
      body: {
        email: input.email.trim().toLowerCase(),
      },
    })
  },

  async resetPassword(input: { token: string; password: string }): Promise<void> {
    await getApiClient().request('/auth/reset-password', 'post', {
      body: {
        token: input.token.trim(),
        password: input.password,
      },
    })
  },

  async previewInvitation(token: string): Promise<Invitation> {
    const preview = await getApiClient().request('/auth/invitation', 'post', {
      body: { token: token.trim() },
    })
    return mapInvitation(preview)
  },

  async acceptInvitation(input: { token: string; password: string }): Promise<void> {
    await getApiClient().request('/auth/accept-invitation', 'post', {
      body: {
        token: input.token.trim(),
        password: input.password,
      },
    })
  },

  async updateProfile(input: { fullName: string; phone?: string }): Promise<User> {
    const phone = input.phone?.trim()
    const user = await getApiClient().request('/auth/me', 'patch', {
      body: {
        fullName: input.fullName.trim(),
        ...(phone !== undefined ? { phone } : {}),
      },
    })
    return mapSafeUser(user)
  },

  async deactivateAccount(password: string): Promise<void> {
    await getApiClient().request('/auth/deactivate', 'post', {
      body: { password },
    })
  },

  async requestPlatformPasswordReset(input: { email: string }): Promise<void> {
    await getApiClient().request('/platform/auth/forgot-password', 'post', {
      body: { email: input.email.trim().toLowerCase() },
    })
  },

  async resetPlatformPassword(input: { token: string; password: string; otp: string }): Promise<void> {
    await getApiClient().request('/platform/auth/reset-password', 'post', {
      body: {
        token: input.token.trim(),
        password: input.password,
        otp: input.otp.trim(),
      },
    })
  },

  async previewPlatformInvitation(token: string): Promise<PlatformAdminInvitationPreview> {
    return getApiClient().request('/platform/auth/invitations/preview', 'post', {
      body: { token: token.trim() },
    })
  },

  async enrolPlatformInvitation(input: { token: string; password: string }): Promise<PlatformAdminEnrolment> {
    return getApiClient().request('/platform/auth/invitations/enrol', 'post', {
      body: {
        token: input.token.trim(),
        password: input.password,
      },
    })
  },

  async activatePlatformInvitation(input: { token: string; otp: string }): Promise<PlatformAdminActivated> {
    return getApiClient().request('/platform/auth/invitations/activate', 'post', {
      body: {
        token: input.token.trim(),
        otp: input.otp.trim(),
      },
    })
  },
}

function isAdminPage() {
  return typeof window !== 'undefined' && /^\/(?:admin|platform)\//.test(window.location.pathname)
}
