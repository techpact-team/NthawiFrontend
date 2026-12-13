'use client'

import { useId, useMemo, useState, useSyncExternalStore } from 'react'
import { Building2, CalendarRange, Search, SlidersHorizontal, UserRound, X } from 'lucide-react'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from './ui/popover'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from './ui/sheet'
import { formatDate, isValidRange } from '@/lib/time'

/** The dashboard scope. A null range keeps the rolling default period. */
export type DashboardScope = {
  workplaceId: string
  employeeId: string
  range: { from: string; to: string } | null
}

type Person = { id: string; fullName: string; employeeCode?: string | null }
type Place = { id: string; name: string }
type Match = { kind: 'employee' | 'workplace'; id: string; label: string; detail: string }
type Draft = { workplaceId: string; employeeId: string; from: string; to: string }

const RESULT_LIMIT = 8
const narrowQuery = '(max-width: 767px)'

function subscribeNarrow(notify: () => void) {
  const media = window.matchMedia(narrowQuery)
  media.addEventListener('change', notify)
  return () => media.removeEventListener('change', notify)
}

/** Phones get a bottom sheet; wider screens get a popover anchored to the button. */
function useNarrow() {
  return useSyncExternalStore(
    subscribeNarrow,
    () => window.matchMedia(narrowQuery).matches,
    () => false,
  )
}

/** Case- and accent-insensitive matching, so "Chikondi" finds "Chikondí". */
function fold(value: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

function periodText(from: string, to: string) {
  if (from === to) return formatDate(from, 'numeric')
  const start = from.slice(0, 4) === to.slice(0, 4) ? formatDate(from, 'short') : formatDate(from, 'numeric')
  return `${start} – ${formatDate(to, 'numeric')}`
}

/** The same limits the server applies: whole dates, in order, up to today, at most 366 days. */
export function rangeProblem(from: string, to: string, today: string): string | null {
  if (!from || !to) return 'Choose a start date and an end date.'
  if (from > to) return 'The start date must be on or before the end date.'
  if (today && to > today) return 'The end date cannot be later than today.'
  if (!isValidRange(from, to)) return 'Choose a period of 366 days or fewer.'
  return null
}

export function DashboardToolbar({
  scope,
  defaultRange,
  defaultLabel,
  today,
  employees,
  workplaces,
  onChange,
}: {
  scope: DashboardScope
  defaultRange: { from: string; to: string }
  /** How the default period reads, such as "Last 7 days". */
  defaultLabel: string
  today: string
  employees: readonly Person[]
  workplaces: readonly Place[]
  onChange: (next: DashboardScope) => void
}) {
  const period = scope.range ?? defaultRange
  const workplace = workplaces.find((w) => w.id === scope.workplaceId)
  const employee = employees.find((e) => e.id === scope.employeeId)
  const applied = (scope.workplaceId ? 1 : 0) + (scope.employeeId ? 1 : 0) + (scope.range ? 1 : 0)
  const workplaceName = workplace?.name ?? 'Selected workplace'
  const employeeName = employee?.fullName ?? 'Selected employee'

  return (
    <div className="dashboard-toolbar" role="group" aria-label="Dashboard filters">
      <div className="toolbar-bar">
        <ScopeSearch
          employees={employees}
          workplaces={workplaces}
          onPick={(match) =>
            onChange(
              match.kind === 'employee'
                ? { ...scope, employeeId: match.id }
                : { ...scope, workplaceId: match.id },
            )
          }
        />
        <FilterControl
          scope={scope}
          defaultRange={defaultRange}
          today={today}
          employees={employees}
          workplaces={workplaces}
          applied={applied}
          onChange={onChange}
        />
      </div>
      <ul className="filter-chips" aria-label="Applied filters">
        <li className={scope.range ? 'filter-chip' : 'filter-chip is-static'}>
          <CalendarRange size={14} aria-hidden="true" />
          <span>
            {scope.range
              ? periodText(period.from, period.to)
              : `${defaultLabel} · ${periodText(period.from, period.to)}`}
          </span>
          {scope.range && (
            <button
              type="button"
              aria-label={`Reset the period to ${defaultLabel.toLowerCase()}`}
              title={`Reset the period to ${defaultLabel.toLowerCase()}`}
              onClick={() => onChange({ ...scope, range: null })}
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </li>
        {scope.workplaceId && (
          <li className="filter-chip">
            <Building2 size={14} aria-hidden="true" />
            <span title={workplaceName}>{workplaceName}</span>
            <button
              type="button"
              aria-label={`Remove workplace filter: ${workplaceName}`}
              title="Remove workplace filter"
              onClick={() => onChange({ ...scope, workplaceId: '' })}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </li>
        )}
        {scope.employeeId && (
          <li className="filter-chip">
            <UserRound size={14} aria-hidden="true" />
            <span title={employeeName}>{employeeName}</span>
            <button
              type="button"
              aria-label={`Remove employee filter: ${employeeName}`}
              title="Remove employee filter"
              onClick={() => onChange({ ...scope, employeeId: '' })}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </li>
        )}
        {applied > 0 && (
          <li>
            <button
              type="button"
              className="text-link filter-clear"
              onClick={() => onChange({ workplaceId: '', employeeId: '', range: null })}
            >
              Clear all filters
            </button>
          </li>
        )}
      </ul>
    </div>
  )
}

/**
 * Searches the complete employee and workplace lists the dashboard already
 * loads (both endpoints return every record, unpaginated). Choosing a result
 * scopes the dashboard; it does not filter anything on the client.
 */
function ScopeSearch({
  employees,
  workplaces,
  onPick,
}: {
  employees: readonly Person[]
  workplaces: readonly Place[]
  onPick: (match: Match) => void
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState(0)
  const list = useId()
  const term = fold(query.trim())
  const matches = useMemo<Match[]>(() => {
    if (!term) return []
    const places = workplaces
      .filter((w) => fold(w.name).includes(term))
      .map((w) => ({ kind: 'workplace' as const, id: w.id, label: w.name, detail: 'Workplace' }))
    const people = employees
      .filter((e) => fold(`${e.fullName} ${e.employeeCode ?? ''}`).includes(term))
      .map((e) => ({
        kind: 'employee' as const,
        id: e.id,
        label: e.fullName,
        detail: e.employeeCode ? `Employee · ${e.employeeCode}` : 'Employee',
      }))
    return [...places, ...people]
  }, [term, employees, workplaces])
  const shown = matches.slice(0, RESULT_LIMIT)
  const expanded = open && term.length > 0
  const active = Math.min(selected, shown.length - 1)

  function pick(match: Match | undefined) {
    if (!match) return
    onPick(match)
    setQuery('')
    setSelected(0)
    setOpen(false)
  }

  const status = !expanded
    ? ''
    : !matches.length
      ? `No employees or workplaces match “${query.trim()}”.`
      : matches.length > shown.length
        ? `Showing ${shown.length} of ${matches.length} matches. Keep typing to narrow the list.`
        : `${matches.length} ${matches.length === 1 ? 'match' : 'matches'}.`

  return (
    <div className="scope-search">
      <Search className="scope-search-icon" size={18} aria-hidden="true" />
      <input
        type="search"
        role="combobox"
        aria-label="Search employees or workplaces"
        aria-controls={list}
        aria-expanded={expanded}
        aria-autocomplete="list"
        aria-activedescendant={expanded && active >= 0 ? `${list}-${active}` : undefined}
        placeholder="Search employees or workplaces"
        autoComplete="off"
        enterKeyHint="search"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setSelected(0)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Escape') {
            if (expanded) {
              e.preventDefault()
              setOpen(false)
            }
            return
          }
          if (!shown.length) return
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            setOpen(true)
            const next = (active + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length
            setSelected(next)
            document.getElementById(`${list}-${next}`)?.scrollIntoView({ block: 'nearest' })
          } else if (e.key === 'Enter' && expanded) {
            e.preventDefault()
            pick(shown[active])
          }
        }}
      />
      <div className="scope-results" hidden={!expanded}>
        <ul role="listbox" id={list} aria-label="Matching employees and workplaces">
          {expanded &&
            shown.map((match, i) => (
              <li
                id={`${list}-${i}`}
                key={`${match.kind}:${match.id}`}
                role="option"
                aria-selected={i === active}
                onPointerMove={() => setSelected(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(match)}
              >
                {match.kind === 'employee' ? (
                  <UserRound size={16} aria-hidden="true" />
                ) : (
                  <Building2 size={16} aria-hidden="true" />
                )}
                <span>
                  <strong>{match.label}</strong>
                  <small>{match.detail}</small>
                </span>
              </li>
            ))}
        </ul>
        {expanded && (!matches.length || matches.length > shown.length) && (
          <p className="caption">{status}</p>
        )}
      </div>
      <span className="sr-only" role="status" aria-live="polite">
        {status}
      </span>
    </div>
  )
}

function FilterControl({
  scope,
  defaultRange,
  today,
  employees,
  workplaces,
  applied,
  onChange,
}: {
  scope: DashboardScope
  defaultRange: { from: string; to: string }
  today: string
  employees: readonly Person[]
  workplaces: readonly Place[]
  applied: number
  onChange: (next: DashboardScope) => void
}) {
  const narrow = useNarrow()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>({ workplaceId: '', employeeId: '', from: '', to: '' })
  const errorId = useId()
  const problem = rangeProblem(draft.from, draft.to, today)
  const people = useMemo(
    () => [...employees].sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [employees],
  )

  function change(next: boolean) {
    if (next) {
      const period = scope.range ?? defaultRange
      setDraft({
        workplaceId: scope.workplaceId,
        employeeId: scope.employeeId,
        from: period.from,
        to: period.to,
      })
    }
    setOpen(next)
  }

  function apply() {
    if (problem) return
    const rolling = draft.from === defaultRange.from && draft.to === defaultRange.to
    onChange({
      workplaceId: draft.workplaceId,
      employeeId: draft.employeeId,
      range: rolling ? null : { from: draft.from, to: draft.to },
    })
    setOpen(false)
  }

  const name = applied ? `Filters, ${applied} applied` : 'Filters'
  const trigger = (
    <>
      <SlidersHorizontal size={19} aria-hidden="true" />
      {applied > 0 && (
        <span className="filter-count" aria-hidden="true">
          {applied}
        </span>
      )}
    </>
  )
  const close = (
    <button
      type="button"
      className="filter-close"
      aria-label="Close filters"
      title="Close"
      onClick={() => setOpen(false)}
    >
      <X size={18} aria-hidden="true" />
    </button>
  )
  const body = (
    <form
      className="filter-panel-body"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        apply()
      }}
    >
      <label className="field">
        Workplace
        <select
          value={draft.workplaceId}
          onChange={(e) => setDraft({ ...draft, workplaceId: e.target.value })}
        >
          <option value="">All workplaces</option>
          {workplaces.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        Employee
        <select
          value={draft.employeeId}
          onChange={(e) => setDraft({ ...draft, employeeId: e.target.value })}
        >
          <option value="">All employees</option>
          {people.map((e) => (
            <option key={e.id} value={e.id}>
              {e.employeeCode ? `${e.fullName} (${e.employeeCode})` : e.fullName}
            </option>
          ))}
        </select>
      </label>
      <div className="filter-dates">
        <label className="field">
          Start date
          <input
            type="date"
            value={draft.from}
            max={draft.to && draft.to < today ? draft.to : today}
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? errorId : undefined}
            onChange={(e) => setDraft({ ...draft, from: e.target.value })}
          />
        </label>
        <label className="field">
          End date
          <input
            type="date"
            value={draft.to}
            min={draft.from || undefined}
            max={today || undefined}
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? errorId : undefined}
            onChange={(e) => setDraft({ ...draft, to: e.target.value })}
          />
        </label>
      </div>
      {problem && (
        <p className="error filter-error" id={errorId} role="alert">
          {problem}
        </p>
      )}
      <div className="filter-panel-actions">
        <button
          type="button"
          className="btn outline"
          onClick={() =>
            setDraft({ workplaceId: '', employeeId: '', from: defaultRange.from, to: defaultRange.to })
          }
        >
          Clear all
        </button>
        <button type="submit" className="btn primary" disabled={Boolean(problem)}>
          Apply filters
        </button>
      </div>
    </form>
  )

  if (narrow) {
    return (
      <Sheet open={open} onOpenChange={change}>
        <SheetTrigger className="toolbar-filter" aria-label={name} title="Filters">
          {trigger}
        </SheetTrigger>
        <SheetContent side="bottom" className="filter-sheet" showCloseButton={false}>
          <div className="filter-panel-head">
            <SheetTitle>Filters</SheetTitle>
            {close}
          </div>
          {body}
        </SheetContent>
      </Sheet>
    )
  }
  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger className="toolbar-filter" aria-label={name} title="Filters">
        {trigger}
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="filter-popover">
        <div className="filter-panel-head">
          <PopoverTitle>Filters</PopoverTitle>
          {close}
        </div>
        {body}
      </PopoverContent>
    </Popover>
  )
}
