import type { components } from '@/docs/contracts/v1/api-types'

/** Local fixture/form errors. Field messages are only produced by the demo adapter. */
export type ApiErrorCode =
  | 'not_configured'
  | 'not_available'
  | 'unauthenticated'
  | 'forbidden'
  | 'not_found'
  | 'validation'
  | 'conflict'
  | 'rate_limited'
  | 'network'
  | 'timeout'
  | 'server'

export class ApiError extends Error {
  constructor(
    public readonly code: ApiErrorCode,
    message?: string,
    /** Only populated by development fixture validation; Contract v1 has no field map. */
    public readonly fields?: Record<string, string>,
  ) {
    super(message ?? code)
    this.name = 'ApiError'
  }
}

export type ContractApiErrorCode = components['schemas']['ApiErrorDetailResponse']['code']
export type ApiHttpErrorCode =
  | ContractApiErrorCode
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'ABORTED'
  | 'INVALID_RESPONSE'

export class ApiHttpError extends Error {
  constructor(
    public readonly code: ApiHttpErrorCode,
    public readonly status: number | null,
    message: string,
    public readonly requestId?: string,
  ) {
    super(message)
    this.name = 'ApiHttpError'
  }
}

const contractCodes = [
  'INVALID_INPUT',
  'UNAUTHENTICATED',
  'SESSION_EXPIRED',
  'RECENT_LOGIN_REQUIRED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'TOO_LARGE',
  'RATE_LIMITED',
  'UNAVAILABLE',
  'REQUEST_TIMEOUT',
  'SERVER_ERROR',
  'ATTENDANCE_VERIFICATION_FAILED',
  'CREDENTIAL_PENDING',
  'CREDENTIAL_REVOKED',
  'INVALID_REGISTRATION_CODE',
  'INVALID_REGISTRATION_RESPONSE',
  'REGISTRATION_CHALLENGE_INVALID',
  'SUPERVISED_REGISTRATION_REQUIRED',
  'REPLACEMENT_REQUEST_REQUIRED',
  'BACKUP_ELIGIBLE_CREDENTIAL',
  'CREDENTIAL_STATE_CONFLICT',
  'WORKPLACE_VERIFICATION_FAILED',
  'STALE_LOCATION',
  'INVITATION_EXPIRED',
  'INVITATION_INVALID',
  'INVITATION_REVOKED',
  'INVITATION_ALREADY_USED',
  'INACTIVE_EMPLOYEE',
  'DEVICE_REGISTRATION_REQUIRED',
  'CORRECTION_REQUEST_CONFLICT',
  'CORRECTION_ALREADY_PENDING',
  'NO_SHIFT_FOR_CORRECTION',
  'EMPLOYEE_HAS_ACTIVE_DEPENDENCIES',
  'PLATFORM_INVITATION_INVALID',
  'PLATFORM_INVITATION_EXPIRED',
  'PLATFORM_INVITATION_REVOKED',
  'PLATFORM_INVITATION_ALREADY_USED',
  'PLATFORM_ADMIN_EXISTS',
  'LAST_ADMIN_PROTECTED',
  'EMPLOYEE_LIMIT_REACHED',
  'WORKPLACE_LIMIT_REACHED',
  'EMPLOYEE_EMAIL_EXISTS',
  'EMPLOYEE_ID_CONFLICT',
  'EMPLOYEE_EMAIL_LOCKED',
  'WORKPLACE_IN_USE',
  'WORKPLACE_UNAVAILABLE',
  'SCHEDULE_UNAVAILABLE',
  'EMPLOYEE_REQUEST_CONFLICT',
  'CONCURRENT_UPDATE',
  'EMPLOYEE_NOT_INVITABLE',
  'ATTENDANCE_REQUEST_CONFLICT',
] as const satisfies readonly ContractApiErrorCode[]

const contractCodeSet = new Set<string>(contractCodes)

type ErrorCopy = { code: ApiHttpErrorCode; title: string; description: string }

export const httpErrorCopy: Record<ApiHttpErrorCode, ErrorCopy> & {
  forStatus: (status: number) => ErrorCopy
} = Object.assign(
  {
    INVITATION_EXPIRED: {
      code: "INVITATION_EXPIRED",
      title: "Invitation expired",
      description: "This invitation has expired. Please contact your organisation administrator for a new invitation.",
    },
    INVITATION_INVALID: {
      code: "INVITATION_INVALID",
      title: "Invalid invitation",
      description: "This invitation link is invalid. Please request a new invitation from your organisation administrator.",
    },
    INVITATION_REVOKED: {
      code: "INVITATION_REVOKED",
      title: "Invitation revoked",
      description: "This invitation is no longer active. Please use your latest invitation or contact your organisation administrator.",
    },
    INVITATION_ALREADY_USED: {
      code: "INVITATION_ALREADY_USED",
      title: "Invitation already used",
      description: "This invitation has already been accepted. Please sign in to access your account.",
    },
    INACTIVE_EMPLOYEE: {
      code: 'INACTIVE_EMPLOYEE',
      title: 'Employee profile inactive',
      description: 'Your employee profile is not active in this organisation.',
    },
    DEVICE_REGISTRATION_REQUIRED: {
      code: 'DEVICE_REGISTRATION_REQUIRED',
      title: 'Attendance device registration required',
      description: 'Register an attendance device and await employer approval before clocking in.',
    },
    CORRECTION_REQUEST_CONFLICT: {
      code: 'CORRECTION_REQUEST_CONFLICT',
      title: 'Correction details changed',
      description: 'This request ID was already used for a different correction. Review your entries and submit again.',
    },
    CORRECTION_ALREADY_PENDING: {
      code: 'CORRECTION_ALREADY_PENDING',
      title: 'Correction already pending',
      description: 'A pending correction request already exists for this shift.',
    },
    NO_SHIFT_FOR_CORRECTION: {
      code: 'NO_SHIFT_FOR_CORRECTION',
      title: 'No scheduled shift found',
      description: 'No scheduled shift was found for this date.',
    },
    EMPLOYEE_HAS_ACTIVE_DEPENDENCIES: {
      code: 'EMPLOYEE_HAS_ACTIVE_DEPENDENCIES',
      title: 'Cannot remove employee yet',
      description: 'Resolve open attendance sessions and pending correction requests before permanently removing this employee.',
    },
    PLATFORM_INVITATION_INVALID: {
      code: 'PLATFORM_INVITATION_INVALID',
      title: 'Invalid administrator invitation',
      description: 'This administrator invitation link is not valid.',
    },
    PLATFORM_INVITATION_EXPIRED: {
      code: 'PLATFORM_INVITATION_EXPIRED',
      title: 'Administrator invitation expired',
      description: 'This administrator invitation has expired. Request a new invitation.',
    },
    PLATFORM_INVITATION_REVOKED: {
      code: 'PLATFORM_INVITATION_REVOKED',
      title: 'Administrator invitation revoked',
      description: 'This administrator invitation is no longer active.',
    },
    PLATFORM_INVITATION_ALREADY_USED: {
      code: 'PLATFORM_INVITATION_ALREADY_USED',
      title: 'Administrator invitation already used',
      description: 'This administrator invitation has already been used. Sign in instead.',
    },
    PLATFORM_ADMIN_EXISTS: {
      code: 'PLATFORM_ADMIN_EXISTS',
      title: 'Administrator already active',
      description: 'This user is already an active platform administrator.',
    },
    LAST_ADMIN_PROTECTED: {
      code: 'LAST_ADMIN_PROTECTED',
      title: 'Last administrator protected',
      description: 'The last operational platform administrator cannot be suspended or revoked.',
    },
    INVALID_INPUT: {
      code: 'INVALID_INPUT',
      title: 'Some details need attention',
      description: 'Check the supplied information and try again.',
    },
    UNAUTHENTICATED: {
      code: 'UNAUTHENTICATED',
      title: 'Please sign in again',
      description: 'Your session has ended. Sign in to continue.',
    },
    SESSION_EXPIRED: {
      code: 'SESSION_EXPIRED',
      title: 'Please sign in again',
      description: 'Your session has ended. Sign in to continue.',
    },
    RECENT_LOGIN_REQUIRED: {
      code: 'RECENT_LOGIN_REQUIRED',
      title: 'Sign in again to continue',
      description: 'For your security, sign in again before registering an attendance credential.',
    },
    FORBIDDEN: {
      code: 'FORBIDDEN',
      title: 'You do not have access to this',
      description: 'Ask your organisation owner if you think you should be able to see this.',
    },
    NOT_FOUND: {
      code: 'NOT_FOUND',
      title: 'We could not find that',
      description: 'It may have been removed, or the link may be incorrect.',
    },
    EMPLOYEE_LIMIT_REACHED: {
      code: 'EMPLOYEE_LIMIT_REACHED',
      title: 'Employee allowance reached',
      description: 'Your employee allowance has been reached. Review your subscription before adding more employees.',
    },
    WORKPLACE_LIMIT_REACHED: {
      code: 'WORKPLACE_LIMIT_REACHED',
      title: 'Workplace allowance reached',
      description: 'Your workplace allowance has been reached. Review your subscription before adding a workplace.',
    },
    EMPLOYEE_EMAIL_EXISTS: {
      code: 'EMPLOYEE_EMAIL_EXISTS',
      title: 'Employee already exists',
      description: 'An employee with this email already exists in this organisation. Open their record or resend their invitation.',
    },
    EMPLOYEE_ID_CONFLICT: {
      code: 'EMPLOYEE_ID_CONFLICT',
      title: 'Employee ID already reserved',
      description: 'This employee identifier is already reserved. Use automatic numbering or a different identifier.',
    },
    EMPLOYEE_EMAIL_LOCKED: {
      code: 'EMPLOYEE_EMAIL_LOCKED',
      title: 'Employee email cannot be changed',
      description: 'The email of an employee with an accepted invitation cannot be changed here.',
    },
    WORKPLACE_IN_USE: {
      code: 'WORKPLACE_IN_USE',
      title: 'Employees are still clocked in',
      description: 'Close open attendance sessions before deleting this workplace.',
    },
    WORKPLACE_UNAVAILABLE: {
      code: 'WORKPLACE_UNAVAILABLE',
      title: 'Workplace unavailable',
      description: 'Select an active workplace available in this organisation.',
    },
    SCHEDULE_UNAVAILABLE: {
      code: 'SCHEDULE_UNAVAILABLE',
      title: 'Schedule unavailable',
      description: 'Select an active schedule available in this organisation.',
    },
    EMPLOYEE_REQUEST_CONFLICT: {
      code: 'EMPLOYEE_REQUEST_CONFLICT',
      title: 'Creation request already used',
      description: 'This creation request was already used for a different or removed employee. Start a new request.',
    },
    CONCURRENT_UPDATE: {
      code: 'CONCURRENT_UPDATE',
      title: 'Someone else saved a change at the same time',
      description: 'Nothing was lost. Try again; your request will be applied once.',
    },
    EMPLOYEE_NOT_INVITABLE: {
      code: 'EMPLOYEE_NOT_INVITABLE',
      title: 'Invitation not needed',
      description: 'Only an invited employee who has not activated their account can receive an invitation. Check their status in the employee list.',
    },
    ATTENDANCE_REQUEST_CONFLICT: {
      code: 'ATTENDANCE_REQUEST_CONFLICT',
      title: 'Attendance attempt changed',
      description: 'This attempt was already used with different details. Start a new check-in or check-out.',
    },
    CONFLICT: {
      code: 'CONFLICT',
      title: 'This change could not be saved',
      description: 'Check whether the record already exists, your plan allowance, and any selected assignments before retrying.',
    },
    TOO_LARGE: {
      code: 'TOO_LARGE',
      title: 'This request is too large',
      description: 'Reduce the amount of information and try again.',
    },
    RATE_LIMITED: {
      code: 'RATE_LIMITED',
      title: 'Too many attempts',
      description: 'Please wait a few minutes before trying again.',
    },
    UNAVAILABLE: {
      code: 'UNAVAILABLE',
      title: 'The service is temporarily unavailable',
      description: 'Please try again in a moment.',
    },
    REQUEST_TIMEOUT: {
      code: 'REQUEST_TIMEOUT',
      title: 'This request took too long',
      description: 'Check whether it completed before trying again.',
    },
    SERVER_ERROR: {
      code: 'SERVER_ERROR',
      title: 'Something went wrong on our side',
      description: 'Please try again in a moment.',
    },
    ATTENDANCE_VERIFICATION_FAILED: {
      code: 'ATTENDANCE_VERIFICATION_FAILED',
      title: 'Your attendance device could not be verified',
      description: 'Retry, use the previously approved device, or ask your employer for a replacement.',
    },
    CREDENTIAL_PENDING: {
      code: 'CREDENTIAL_PENDING',
      title: 'Registration awaiting employer approval',
      description: 'Your employer must approve this credential before it can record attendance.',
    },
    CREDENTIAL_REVOKED: {
      code: 'CREDENTIAL_REVOKED',
      title: 'This credential was revoked',
      description: 'Ask your employer to authorise a replacement or request an attendance exception.',
    },
    INVALID_REGISTRATION_CODE: {
      code: 'INVALID_REGISTRATION_CODE',
      title: 'The registration code cannot be used',
      description: 'It may have expired, been used, or been issued to someone else. Ask your employer for a fresh code.',
    },
    INVALID_REGISTRATION_RESPONSE: {
      code: 'INVALID_REGISTRATION_RESPONSE',
      title: 'Device verification did not complete',
      description: 'Ask your employer for a fresh code, then try again on your attendance phone.',
    },
    REGISTRATION_CHALLENGE_INVALID: {
      code: 'REGISTRATION_CHALLENGE_INVALID',
      title: 'Device verification expired',
      description: 'Ask your employer for a fresh registration code and try again.',
    },
    SUPERVISED_REGISTRATION_REQUIRED: {
      code: 'SUPERVISED_REGISTRATION_REQUIRED',
      title: 'Employer verification is required',
      description: 'Ask your employer to verify your identity in person and issue a registration code.',
    },
    REPLACEMENT_REQUEST_REQUIRED: {
      code: 'REPLACEMENT_REQUEST_REQUIRED',
      title: 'A replacement must be requested first',
      description: 'On your attendance phone, request a replacement device. Your employer can then issue a registration code.',
    },
    BACKUP_ELIGIBLE_CREDENTIAL: {
      code: 'BACKUP_ELIGIBLE_CREDENTIAL',
      title: 'This device does not meet your workplace policy',
      description: 'Your workplace requires a non-backup credential. Use a device that cannot restore the passkey from a backup.',
    },
    CREDENTIAL_STATE_CONFLICT: {
      code: 'CREDENTIAL_STATE_CONFLICT',
      title: 'Registration has changed',
      description: 'Refresh the page to see the latest status before trying again.',
    },
    WORKPLACE_VERIFICATION_FAILED: {
      code: 'WORKPLACE_VERIFICATION_FAILED',
      title: 'The workplace code could not be confirmed',
      description: 'Scan the current workplace QR or enter the correct PIN and try again.',
    },
    STALE_LOCATION: {
      code: 'STALE_LOCATION',
      title: 'The location reading is too old',
      description: 'Acquire a fresh location and try again.',
    },
    NETWORK_ERROR: {
      code: 'NETWORK_ERROR',
      title: 'No internet connection',
      description: 'Check your connection and try again.',
    },
    TIMEOUT: {
      code: 'TIMEOUT',
      title: 'This is taking longer than expected',
      description: 'Your connection may be slow. Please try again.',
    },
    ABORTED: {
      code: 'ABORTED',
      title: 'Request cancelled',
      description: 'The request was cancelled before it finished.',
    },
    INVALID_RESPONSE: {
      code: 'INVALID_RESPONSE',
      title: 'The service returned an unexpected response',
      description: 'Please try again in a moment.',
    },
  } satisfies Record<ApiHttpErrorCode, ErrorCopy>,
  {
    forStatus(status: number): ErrorCopy {
      const statusCode: Partial<Record<number, ContractApiErrorCode>> = {
        400: 'INVALID_INPUT',
        401: 'UNAUTHENTICATED',
        403: 'FORBIDDEN',
        404: 'NOT_FOUND',
        408: 'REQUEST_TIMEOUT',
        409: 'CONFLICT',
        413: 'TOO_LARGE',
        429: 'RATE_LIMITED',
        500: 'SERVER_ERROR',
        503: 'UNAVAILABLE',
      }
      return httpErrorCopy[statusCode[status] ?? 'SERVER_ERROR']
    },
  },
)

export async function readApiError(response: Response): Promise<ContractApiErrorEnvelope | null> {
  try {
    const value: unknown = await response.clone().json()
    if (!value || typeof value !== 'object') return null
    const envelope = value as Partial<ContractApiErrorEnvelope>
    const detail = envelope.error
    if (
      envelope.success !== false ||
      !detail ||
      typeof detail !== 'object' ||
      !contractCodeSet.has(detail.code) ||
      typeof detail.message !== 'string'
    ) return null
    return envelope as ContractApiErrorEnvelope
  } catch {
    return null
  }
}

type ContractApiErrorEnvelope = components['schemas']['ApiErrorResponse']

const COPY: Record<ApiErrorCode, { title: string; description: string }> = {
  not_configured: {
    title: 'Nthawi is not connected yet',
    description: 'This site has not been connected to the Nthawi service. Please try again later or contact support.',
  },
  not_available: {
    title: 'This is not available yet',
    description: 'This part of Nthawi has not been switched on yet.',
  },
  unauthenticated: {
    title: 'Please sign in again',
    description: 'Your session has ended. Sign in to continue.',
  },
  forbidden: {
    title: 'You do not have access to this',
    description: 'Ask your organisation owner if you think you should be able to see this.',
  },
  not_found: {
    title: 'We could not find that',
    description: 'It may have been removed, or the link may be incorrect.',
  },
  validation: {
    title: 'Some details need attention',
    description: 'Check the highlighted fields and try again.',
  },
  conflict: {
    title: 'This change could not be saved',
    description: 'Check whether the record already exists, your plan allowance, and any selected assignments before retrying.',
  },
  rate_limited: {
    title: 'Too many attempts',
    description: 'Please wait a few minutes before trying again.',
  },
  network: {
    title: 'No internet connection',
    description: 'Check your connection and try again.',
  },
  timeout: {
    title: 'This is taking longer than expected',
    description: 'Your connection may be slow. Please try again.',
  },
  server: {
    title: 'Something went wrong on our side',
    description: 'Please try again in a moment.',
  },
}

export function describeError(error: unknown): {
  code: ApiErrorCode | ApiHttpErrorCode
  title: string
  description: string
} {
  if (error instanceof ApiHttpError) {
    const copy = httpErrorCopy[error.code]
    if (error.code === 'NETWORK_ERROR' && typeof navigator !== 'undefined' && navigator.onLine)
      return httpErrorCopy.UNAVAILABLE
    return {
      code: error.code,
      title: copy.title,
      description: copy.description,
    }
  }
  if (error instanceof ApiError) {
    const copy = COPY[error.code]
    const custom = error.message !== error.code ? error.message : undefined
    return { code: error.code, title: copy.title, description: custom ?? copy.description }
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { code: 'network', ...COPY.network }
  }
  return { code: 'server', ...COPY.server }
}

export function isUnauthenticatedError(error: unknown): boolean {
  if (error instanceof ApiHttpError) return error.status === 401 || error.code === 'UNAUTHENTICATED' || error.code === 'SESSION_EXPIRED'
  if (error instanceof ApiError) return error.code === 'unauthenticated'
  return false
}

export function isTransientNetworkError(error: unknown): boolean {
  if (error instanceof ApiHttpError) return error.code === 'NETWORK_ERROR' || error.code === 'TIMEOUT' || error.code === 'REQUEST_TIMEOUT' || error.code === 'INVALID_RESPONSE' || (error.status ?? 0) >= 500
  if (error instanceof ApiError) return error.code === 'network' || error.code === 'timeout'
  return false
}

export function isConflictError(error: unknown): boolean {
  if (error instanceof ApiHttpError) return error.status === 409 || error.code === 'CONFLICT'
  if (error instanceof ApiError) return error.code === 'conflict'
  return false
}

export function isForbiddenError(error: unknown): boolean {
  if (error instanceof ApiHttpError) return error.status === 403 || error.code === 'FORBIDDEN'
  if (error instanceof ApiError) return error.code === 'forbidden'
  return false
}

export function isNotFoundError(error: unknown): boolean {
  if (error instanceof ApiHttpError) return error.status === 404 || error.code === 'NOT_FOUND'
  if (error instanceof ApiError) return error.code === 'not_found'
  return false
}
