import type { ButtonHTMLAttributes, PropsWithChildren, ReactNode } from 'react'
import { AlertCircle, CheckCircle2, Inbox, X } from 'lucide-react'

export function PageHeader({ eyebrow, title, description, actions }: {
  eyebrow?: string
  title: string
  description: string
  actions?: ReactNode
}) {
  return (
    <header className="page-header">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  )
}

export function Card({ children, className = '' }: PropsWithChildren<{ className?: string }>) {
  return <section className={`card ${className}`}>{children}</section>
}

export function CardHeader({ title, description, action }: {
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="card-header">
      <div><h2>{title}</h2>{description && <p>{description}</p>}</div>
      {action}
    </div>
  )
}

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger' }) {
  return <button className={`button button-${variant} ${className}`} {...props} />
}

export function Badge({ tone = 'neutral', children }: PropsWithChildren<{
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info'
}>) {
  return <span className={`badge badge-${tone}`}>{children}</span>
}

export function Stat({ label, value, note, icon }: {
  label: string
  value: string | number
  note?: string
  icon?: ReactNode
}) {
  return (
    <Card className="stat">
      <div className="stat-icon">{icon}</div>
      <div>
        <p>{label}</p>
        <strong>{value}</strong>
        {note && <small>{note}</small>}
      </div>
    </Card>
  )
}

export function EmptyState({ title, description, action }: {
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="empty-state">
      <Inbox aria-hidden="true" />
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  )
}

export function LoadingState() {
  return <div className="loading" role="status"><span /> Loading pantry data…</div>
}

export function InlineAlert({ tone = 'warning', children }: PropsWithChildren<{
  tone?: 'warning' | 'danger' | 'success'
}>) {
  return (
    <div className={`inline-alert ${tone}`} role={tone === 'danger' ? 'alert' : 'status'}>
      {tone === 'success' ? <CheckCircle2 /> : <AlertCircle />}
      <span>{children}</span>
    </div>
  )
}

export function Dialog({ open, title, description, onClose, children }: PropsWithChildren<{
  open: boolean
  title: string
  description?: string
  onClose(): void
}>) {
  if (!open) return null
  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.currentTarget === event.target) onClose()
    }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
        <div className="dialog-heading">
          <div><h2 id="dialog-title">{title}</h2>{description && <p>{description}</p>}</div>
          <button className="icon-button" onClick={onClose} aria-label="Close dialog"><X /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Field({ label, error, hint, children }: PropsWithChildren<{
  label: string
  error?: string
  hint?: string
}>) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && !error && <small>{hint}</small>}
      {error && <small className="field-error">{error}</small>}
    </label>
  )
}

export function Progress({ value, max, label }: { value: number; max: number; label: string }) {
  const percent = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0
  return (
    <div className="progress-wrap">
      <div className="progress-label"><span>{label}</span><strong>{value} / {max}</strong></div>
      <div className="progress" role="progressbar" aria-valuenow={value} aria-valuemax={max}>
        <span style={{ width: `${percent}%` }} />
      </div>
    </div>
  )
}

export function formatDate(value: string, withTime = false): string {
  const date = new Date(value.includes('T') ? value : `${value}T12:00:00`)
  return new Intl.DateTimeFormat('en-US', withTime
    ? { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }
    : { month: 'short', day: 'numeric', year: 'numeric' }).format(date)
}

export function formatNumber(value: number, digits = 0): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }).format(value)
}
