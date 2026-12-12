'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowRight, Search } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from './ui/dialog'
import { searchDestination, type AppArea, type NavEntry } from '@/lib/navigation'

type Command = { title: string; detail: string; href: string }

export function QuickActions({
  area,
  base,
  entries,
  section,
  owner,
}: {
  area: AppArea
  base: string
  entries: readonly NavEntry[]
  section: string
  owner: boolean
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useId()
  const router = useRouter()
  const params = useSearchParams()

  function changeOpen(next: boolean) {
    setOpen(next)
    if (next) {
      setQuery('')
      setSelected(0)
    }
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        !(event.metaKey || event.ctrlKey) ||
        event.key.toLowerCase() !== 'k' ||
        event.altKey ||
        event.shiftKey ||
        event.isComposing ||
        event.repeat
      )
        return
      // Don't interrupt an edit in another modal (including the mobile drawer).
      if (!open && document.querySelector('[role="dialog"]:not([hidden])')) return
      event.preventDefault()
      changeOpen(!open)
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [open])

  const destinations: Command[] = entries.map(([group, path, label]) => ({
    title: label,
    detail: group || 'Employee app',
    href: `${base}/${path}`,
  }))
  let shortcuts: Command[]
  if (area === 'employee') {
    shortcuts = [
      { title: 'Clock in or out', detail: 'Time clock', href: `${base}/clock` },
      {
        title: 'Request a correction',
        detail: 'My attendance',
        href: `${base}/history?action=correct-shift`,
      },
    ]
  } else if (area === 'platform') {
    shortcuts = [
      { title: 'Review payment references', detail: 'Billing', href: `${base}/subscriptions` },
    ]
  } else {
    shortcuts = [
      {
        title: 'Review correction requests',
        detail: 'Time & attendance',
        href: `${base}/attendance/corrections`,
      },
    ]
    if (owner)
      shortcuts.unshift({
        title: 'Invite an employee',
        detail: 'Workforce',
        href: `${base}/employees?action=invite`,
      })
  }
  const term = query.trim()
  const commands = [...shortcuts, ...destinations].filter((c) =>
    `${c.title} ${c.detail}`.toLowerCase().includes(term.toLowerCase()),
  )
  const target = searchDestination(area, section)
  if (term && target) {
    const next = new URLSearchParams(target.path === section ? params.toString() : '')
    next.set('q', term)
    commands.push({
      title: `Find “${term}” in ${target.label}`,
      detail: 'Search records',
      href: `${base}/${target.path}?${next}`,
    })
  }
  const active = Math.min(selected, commands.length - 1)
  function choose(command?: Command) {
    if (!command) return
    changeOpen(false)
    router.push(command.href, { scroll: false })
  }
  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger
        ref={trigger}
        className="quick-trigger"
        aria-keyshortcuts="Meta+K Control+K"
        title="Search and quick actions (⌘ K or Ctrl K)"
      >
        <Search size={16} aria-hidden="true" />
        {/* The visible text is the accessible name (WCAG 2.5.3); on phones it is visually hidden. */}
        <span>Search and actions</span>
        {/* Announced through aria-keyshortcuts instead of as part of the name. */}
        <kbd aria-hidden="true">⌘ K</kbd>
      </DialogTrigger>
      <DialogContent initialFocus={input} finalFocus={trigger} className="quick-dialog sm:max-w-xl">
        <DialogTitle>Quick actions</DialogTitle>
        <DialogDescription>
          Find a page or task{target ? `, or search ${target.label}` : ''}.
        </DialogDescription>
        <label className="command-input">
          <Search size={18} />
          <input
            ref={input}
            role="combobox"
            aria-label="Search quick actions"
            aria-controls={list}
            aria-expanded={open}
            aria-autocomplete="list"
            aria-activedescendant={active < 0 ? undefined : `${list}-${active}`}
            placeholder="Type to search…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setSelected(0)
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return
              if (e.key === 'Enter') {
                e.preventDefault()
                choose(commands[active])
              }
              if (commands.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
                e.preventDefault()
                const index =
                  (active + (e.key === 'ArrowDown' ? 1 : -1) + commands.length) % commands.length
                setSelected(index)
                document.getElementById(`${list}-${index}`)?.scrollIntoView({ block: 'nearest' })
              }
            }}
          />
        </label>
        <ul role="listbox" id={list} aria-label="Matching actions" className="command-list">
          {commands.map((command, i) => (
            <li
              id={`${list}-${i}`}
              key={command.title}
              role="option"
              aria-selected={i === active}
              onPointerMove={() => setSelected(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(command)}
            >
              <span>
                <strong>{command.title}</strong>
                <small>{command.detail}</small>
              </span>
              <ArrowRight size={16} />
            </li>
          ))}
        </ul>
        {!commands.length && <p role="status">No matching actions. Try a page name or task.</p>}
        <small>↑ ↓ to browse · Enter to select · Esc to close</small>
      </DialogContent>
    </Dialog>
  )
}
