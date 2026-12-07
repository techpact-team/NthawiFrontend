/**
 * Employee-facing invitation copy. The Phase 39 API contract does not expose
 * a machine-readable expiry/used/replaced state, so those cases share one
 * safe message. A backend that identifies expiry gets the precise wording.
 */
export const EXPIRED_INVITATION_MESSAGE =
  'This invitation has expired. Contact your employer for a new invitation.'

export const INVALID_INVITATION_MESSAGE =
  'This invitation link is invalid, has already been used, or was replaced by a newer invitation. Ask your employer for a fresh link.'

export function invitationFailureMessage(error: unknown) {
  return error instanceof Error && /expir/i.test(error.message)
    ? EXPIRED_INVITATION_MESSAGE
    : INVALID_INVITATION_MESSAGE
}
