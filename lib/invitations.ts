import { ApiHttpError, describeError } from './api/errors'

/**
 * Employee-facing invitation copy. Uses the structured v0.2.3 invitation
 * error codes when provided by the API client, and falls back to safe generic
 * messages when the error has no specific invitation code.
 */
export const EXPIRED_INVITATION_MESSAGE =
  'This invitation has expired. Contact your employer for a new invitation.'

export const INVALID_INVITATION_MESSAGE =
  'This invitation link is invalid, has already been used, or was replaced by a newer invitation. Ask your employer for a fresh link.'

export function invitationFailureMessage(error: unknown) {
  if (
    error instanceof ApiHttpError &&
    (error.code === 'INVITATION_EXPIRED' ||
      error.code === 'INVITATION_INVALID' ||
      error.code === 'INVITATION_REVOKED' ||
      error.code === 'INVITATION_ALREADY_USED')
  ) {
    return describeError(error).description
  }
  return error instanceof Error && /expir/i.test(error.message)
    ? EXPIRED_INVITATION_MESSAGE
    : INVALID_INVITATION_MESSAGE
}
