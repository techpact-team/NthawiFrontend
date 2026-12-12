import type { AttendanceAction, Session } from '@/lib/domain/types'

export type AttendanceDraft = { at: string; action: AttendanceAction; date: string; time: string; clientRequestId?: string }

export function readDraft(key: string): AttendanceDraft | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null')
    if (
      !value ||
      (value.action !== 'check_in' && value.action !== 'check_out') ||
      typeof value.at !== 'string' ||
      typeof value.date !== 'string' ||
      typeof value.time !== 'string'
    ) return null
    return value
  } catch {
    return null
  }
}

export function pendingDraftKey(organisation: string, employee: string, user: string) {
  const scope = `.pending:${organisation}:${employee}:${user}`
  const key = `nthawi${scope}`
  try {
    if (localStorage.getItem(key) !== null) return key
    // Finish a pre-rename draft in place, using its exact organisation, employee and user scope.
    return Object.keys(localStorage).find(
      (candidate) => candidate.slice(candidate.indexOf('.')) === scope && readDraft(candidate),
    ) ?? key
  } catch {
    return key
  }
}

export function pendingKeysForSignOut(session: Session) {
  const user = session.user.id
  const scopes = new Set(
    session.memberships
      .filter((member) => member.employeeId)
      .map((member) => `.pending:${member.organisationId}:${member.employeeId}:${user}`),
  )
  return Object.keys(localStorage).filter((key) => {
    if (key.startsWith('nthawi.pending:')) return key.endsWith(`:${user}`)
    return scopes.has(key.slice(key.indexOf('.'))) && readDraft(key) !== null
  })
}
