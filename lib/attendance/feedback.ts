import type { AttendanceFailureCode } from '@/lib/domain/types'

const messages: Record<AttendanceFailureCode, string> = {
  attendance_verification_failed: 'Your attendance device could not be verified. Retry, use the previously approved device, or request a replacement.',
  credential_revoked: 'This credential was revoked. Ask your employer to authorise a replacement or request an attendance exception.',
  credential_pending: 'Registration awaiting employer approval. Your employer must approve it before you can record attendance.',
  device_registration_required: 'Attendance device registration is required. Ask your employer for a registration code before clocking in.',
  inactive_employee: 'Your employee profile is inactive in this organisation.',
  missing_schedule_assignment: 'No work schedule is assigned to your profile. Ask your supervisor to assign a schedule.',
  no_scheduled_shift: 'You have no scheduled shift available for this period.',
  clock_in_window_not_open: 'Your clock-in window is not open yet.',
  clock_in_window_closed: 'The clock-in window for this shift has closed.',
  outside_boundary: 'You appear to be outside the permitted workplace boundary.',
  low_accuracy: 'Location accuracy is insufficient. Move to an open area and try again.',
  invalid_workplace_configuration:
    'Contact your workplace administrator to review workplace settings and attendance credentials.',
  invalid_qr: 'This is not a current workplace QR code. Scan the poster again.',
  invalid_pin: 'That PIN does not match an active workplace. Check the digits and try again.',
  workplace_not_assigned:
    'This is not your assigned workplace. Check your assignment with your supervisor.',
  employment_inactive: 'Your employee record is not active for this work date.',
  no_eligible_shift: 'No eligible scheduled shift was found for this clock-in time.',
  stale_location: 'Acquire a fresh location or check your device clock.',
  duplicate_check_in: 'A check-in already exists. Review your history before trying again.',
  already_complete: 'This shift already has a check-out.',
  no_open_check_in: 'No open check-in was found for this shift.',
  rate_limited: 'Too many PIN attempts. Wait before trying again.',
}

/** The backend distinguishes the two low-accuracy cases with `error.detail`. */
type Detail = import('@/docs/contracts/v1/api-types').components['schemas']['AttendanceRejectionErrorResponse']['detail']

export function attendanceFailureMessage(code: AttendanceFailureCode, detail?: Detail) {
  if (code === 'low_accuracy' && detail === 'boundary_overlap') {
    return 'Your location uncertainty overlaps the workplace boundary. Move farther inside and try again.'
  }
  if (code === 'attendance_verification_failed' && detail === 'challenge_missing_or_expired') {
    return 'Personal verification expired. Try again for a fresh challenge or request an attendance exception.'
  }
  if (code === 'attendance_verification_failed' && detail === 'credential_policy_mismatch') {
    return 'Your registered credential does not meet the employer’s current policy. Register a replacement or request an exception.'
  }
  return messages[code]
}
