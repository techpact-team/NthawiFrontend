'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Sparkles, Send, Plus } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle, DialogTrigger, DialogDescription } from '@/components/ui/dialog'
import { useSWRConfig } from 'swr'
import { useAuthSession } from '@/lib/api/session'

type Reply = { text: string; confirmationToken?: string; preview?: string[]; workspaceSlug?: string }
type Message = { role: 'user' | 'assistant'; text: string }
type Decision = { token: string; preview: string[] }

// Temporary pilot transport for the candidate contract. No provider key or direct
// Groq call is present in the browser. Move to generated transport after release pinning.
async function request(path: 'status' | 'message' | 'confirm' | 'cancel', body?: object, signal?: AbortSignal) {
  const response = await fetch('/api/v1/copilot/' + path, {
    method: body ? 'POST' : 'GET', credentials: 'include', cache: 'no-store', signal,
    headers: body ? { 'Content-Type': 'application/json', 'X-Nthawi-Request': '1' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!response.ok) {
    if (response.status === 429) throw Error('The free pilot usage allowance has been reached. Try again later.')
    if (response.status === 401) throw Error('Please sign in again.')
    if (response.status === 403) throw Error('This operation is not permitted.')
    if (response.status === 409) throw Error('This action is no longer pending. Check the workspace before trying again.')
    throw Error('Copilot could not complete the request. Check the workspace before retrying an action.')
  }
  return response.json() as Promise<unknown>
}
function replyOf(value: unknown): Reply {
  if (!value || typeof value !== 'object' || !('text' in value) || typeof value.text !== 'string') throw Error('Invalid assistant response.')
  const reply = value as Reply
  if (reply.confirmationToken !== undefined && (typeof reply.confirmationToken !== 'string' || !Array.isArray(reply.preview) || !reply.preview.every(v => typeof v === 'string'))) throw Error('Invalid action preview.')
  return reply
}

export function Copilot({ organisation, owner }: { organisation?: string; owner: boolean }) {
  const [enabled, setEnabled] = useState(false)
  const [open, setOpen] = useState(false)
  const [online, setOnline] = useState(true)
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [pending, setPending] = useState(false)
  const [decision, setDecision] = useState<Decision | null>(null)
  const [error, setError] = useState('')
  const [createdWorkspace, setCreatedWorkspace] = useState('')
  const requestRef = useRef<AbortController | null>(null)
  const busy = useRef(false)
  const router = useRouter()
  const { mutate } = useSWRConfig()
  const auth = useAuthSession()

  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    update()
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    const controller = new AbortController()
    request('status', undefined, controller.signal).then(value => {
      if (!controller.signal.aborted) setEnabled(Boolean(value && typeof value === 'object' && 'enabled' in value && value.enabled === true))
    }).catch(() => {})
    return () => {
      controller.abort()
      requestRef.current?.abort()
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  async function run(path: 'message' | 'confirm' | 'cancel', body: object) {
    if (!online || busy.current) return
    busy.current = true
    setPending(true)
    setError('')
    const controller = new AbortController()
    requestRef.current = controller
    const timer = window.setTimeout(() => controller.abort(), 35000)
    try {
      const reply = replyOf(await request(path, body, controller.signal))
      if (controller.signal.aborted) return
      setMessages(previous => [...previous, { role: 'assistant', text: reply.text }])
      setDecision(reply.confirmationToken && reply.preview ? { token: reply.confirmationToken, preview: reply.preview } : null)
      if (path === 'confirm') {
        await auth.refresh().catch(() => {})
        await mutate(() => true, undefined, { revalidate: true }).catch(() => {})
        if (reply.workspaceSlug) setCreatedWorkspace(reply.workspaceSlug)
      }
    } catch (failure) {
      if (path === 'confirm') setDecision(null)
      setError(path === 'confirm' ? 'Confirmation outcome could not be verified. Check Employees or Workspaces before retrying. ' + (failure instanceof Error ? failure.message : '') :
        failure instanceof Error ? failure.message : 'Copilot is unavailable.')
    } finally {
      window.clearTimeout(timer)
      requestRef.current = null
      busy.current = false
      setPending(false)
    }
  }

  function send(text: string) {
    if (!text.trim() || busy.current || decision || !online) return
    const context = messages.slice(-6).map(m => m.role + ': ' + m.text).join('\n').slice(-1600)
    setMessages(previous => [...previous, { role: 'user', text }])
    setInput('')
    void run('message', { message: text.trim().slice(0, 1500), ...(organisation ? { organisation } : {}), ...(context ? { context } : {}) })
  }

  if (!enabled) return null
  const suggestions = owner ? ['Add and invite employees', 'Create a working schedule', 'Create a workspace', 'Summarize attendance'] : ['How do I use Nthawi?', 'Summarize my attendance']
  return (
    <Dialog open={open} onOpenChange={next => { if (!busy.current) setOpen(next) }}>
      <DialogTrigger className="quick-trigger" aria-label="Open Nthawi Copilot" title="Nthawi Copilot"><Sparkles size={18} /></DialogTrigger>
      <DialogContent className="nthawi-copilot-panel">
        <div className="nthawi-copilot-heading">
          <DialogTitle><Sparkles size={18} /> Nthawi Copilot</DialogTitle>
          <DialogDescription>Free pilot · Use fictional employee information only.</DialogDescription>
        </div>
        <div className="nthawi-copilot-log" role="log" aria-live="polite">
          {!messages.length && <div className="nthawi-copilot-welcome">
            <strong>How can I help you today?</strong>
            {suggestions.map(text => <button className="btn outline" key={text} disabled={!online || pending} onClick={() => send(text)}>{text}</button>)}
          </div>}
          {messages.map((message, index) => <div key={index} className={'nthawi-copilot-message ' + message.role}><small>{message.role === 'user' ? 'You' : 'Copilot'}</small><p>{message.text}</p></div>)}
          {decision && <section className="nthawi-copilot-preview" aria-label="Proposed action">
            <strong>Review proposed changes</strong>
            <ul>{decision.preview.map((line,index) => <li key={index}>{line}</li>)}</ul>
            <p>Nothing is executed until you confirm.</p>
            <div className="row">
              <button className="btn primary" disabled={pending || !online} onClick={() => void run('confirm', { confirmationToken: decision.token })}>Confirm</button>
              <button className="btn outline" disabled={pending || !online} onClick={() => void run('cancel', { confirmationToken: decision.token })}>Cancel</button>
            </div>
          </section>}
          {createdWorkspace && <button className="btn outline" disabled={pending} onClick={() => router.push('/workspace/' + encodeURIComponent(createdWorkspace) + '/dashboard')}>Open created workspace</button>}
          {pending && <p role="status">Working on your request…</p>}
          {error && <p role="alert">{error}</p>}
          {!online && <p role="status">Copilot requires an internet connection. Offline attendance remains available.</p>}
        </div>
        <form className="nthawi-copilot-composer" onSubmit={event => { event.preventDefault(); send(input) }}>
          <button type="button" className="quick-trigger" aria-label="New conversation" title="New conversation" disabled={pending || Boolean(decision)} onClick={() => { setMessages([]); setError(''); setCreatedWorkspace('') }}><Plus size={18} /></button>
          <textarea aria-label="Ask Nthawi Copilot" placeholder="Ask Nthawi anything…" rows={2} maxLength={1500} value={input} onChange={event => setInput(event.target.value)} disabled={pending || Boolean(decision) || !online} />
          <button type="submit" className="btn primary" aria-label="Send message" disabled={!input.trim() || pending || Boolean(decision) || !online}><Send size={18} /></button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
