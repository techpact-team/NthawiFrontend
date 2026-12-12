import type { EmployeeInput } from '@/lib/domain/types'

export type CreationRequest = { digest: string; id: string }
const prefix = 'nthawi.employee-create:'
export const creationStorageKey = (userId: string, slug: string) => `${prefix}${userId}:${slug}`

export async function creationRequest(key: string, input: EmployeeInput, previous: CreationRequest | null): Promise<CreationRequest> {
  const canonical = JSON.stringify([input.fullName.trim(), input.email.trim().toLowerCase(),
    input.phone?.trim() || null, input.position.trim(), input.role,
    input.workplaceId || null, input.scheduleId || null, input.employeeCode?.trim() || null])
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical))
  const digest = Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('')
  let saved = previous
  try { saved = saved ?? JSON.parse(sessionStorage.getItem(key) || 'null') as CreationRequest | null } catch { /* storage disabled */ }
  if (saved?.digest === digest && /^[0-9a-f-]{36}$/i.test(saved.id)) return saved
  const next = { digest, id: crypto.randomUUID() }
  try { sessionStorage.setItem(key, JSON.stringify(next)) } catch { /* in-memory retry still works */ }
  return next
}

export function forgetCreationRequest(key: string) {
  try { sessionStorage.removeItem(key) } catch { /* storage disabled */ }
}

export function clearCreationRequests() {
  try {
    for (const key of Object.keys(sessionStorage)) if (key.startsWith(prefix)) sessionStorage.removeItem(key)
  } catch { /* storage disabled */ }
}
