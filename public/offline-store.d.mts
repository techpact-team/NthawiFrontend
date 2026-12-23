export interface OfflineScope { userId: string; organisationId: string; employeeId: string }
export interface OfflineShift extends OfflineScope { date: string; timezone: string; start: number; end: number; checkInRecorded: boolean }
export interface OfflinePermit extends OfflineShift { preparedAt: number; expiresAt: number }
export interface OfflineEvent { at: string; time: string }
export interface OfflineBatch {
  id: string; scope: string; userId: string; date: string; end: number;
  checkInRecorded: boolean; createdAt: number; sealed: boolean;
  checkIn?: OfflineEvent; checkOut?: OfflineEvent;
  attempts?: number; rejected?: boolean; nextAttemptAt?: number;
  lastFailure?: { kind: FailureKind; code: string; at: number };
}
export type FailureKind = 'auth' | 'permanent' | 'transient'
export function classifyFailure(failure: { status?: number | null; code?: string }): FailureKind
export function withFailure(batch: OfflineBatch, failure: { status?: number | null; code?: string }, now?: number): OfflineBatch
export function recordFailure(scope: OfflineScope, id: string, failure: { status?: number | null; code?: string }, now?: number): Promise<OfflineBatch | null>
export function discardBatch(scope: OfflineScope, id: string): Promise<void>
export function scopeKey(scope: OfflineScope): string
export function preparePermit(input: OfflineShift, storage?: Storage, now?: number): OfflinePermit
export function readPermit(storage?: Storage, now?: number): OfflinePermit | null
export function clearPermit(storage?: Storage): void
export function grantOfflineConsent(scope: OfflineScope, storage?: Storage): void
export function hasOfflineConsent(scope: OfflineScope, storage?: Storage): boolean
export type OfflineStatusReason = 'employer' | 'no_shift' | 'failed' | 'disabled'
export function noteOfflineStatus(reason: OfflineStatusReason, storage?: Storage, now?: number): void
export function clearOfflineStatus(storage?: Storage): void
export type OfflineReadiness =
  | { state: 'ready'; permit: OfflinePermit }
  | { state: 'expired'; date: string }
  | { state: 'signed_out' | 'employer' | 'not_prepared' | 'unavailable' | OfflineStatusReason }
export function offlineReadiness(storage?: Storage, now?: number): OfflineReadiness
export function appendCapture(p: OfflinePermit, prior: OfflineBatch | undefined, action: 'check_in' | 'check_out', now: number, id: string): OfflineBatch
export function readyToSync(batch: OfflineBatch, now?: number, manual?: boolean): boolean
export function savedTimes(batch: OfflineBatch): string
export function syncStatus(batch: OfflineBatch): string
export function correctionBody(batch: OfflineBatch): { date: string; type: 'connection_failed'; reason: string; proposedCheckIn?: string; proposedCheckOut?: string; clientRequestId: string }
export function listBatches(scope: OfflineScope): Promise<OfflineBatch[]>
export function captureOffline(scope: OfflineScope, action: 'check_in' | 'check_out', date: string): Promise<OfflineBatch>
export function sealBatch(scope: OfflineScope, id: string): Promise<OfflineBatch | null>
export function acknowledgeBatch(scope: OfflineScope, id: string): Promise<void>
export function hasOfflineDrafts(userId: string): Promise<boolean>
export function purgeOfflineDrafts(userId: string): Promise<void>
