import { useState } from 'react'
import { Database, Download, RotateCcw, Save, ShieldCheck } from 'lucide-react'
import { usePantry } from '../data/PantryContext'
import { Badge, Button, Card, CardHeader, Field, formatDate, InlineAlert, PageHeader } from '../components/ui'
import { createPantryBackup, parsePantryBackup } from '../domain/stateBackupService'

export function SettingsPage() {
  const { state, actions } = usePantry()
  const [settings, setSettings] = useState(state.settings)
  const [saved, setSaved] = useState(false)
  const [backupMessage, setBackupMessage] = useState('')
  const [backupError, setBackupError] = useState(false)

  function submit(event: React.FormEvent) {
    event.preventDefault()
    actions.updateSettings(settings)
    setSaved(true)
    window.setTimeout(() => setSaved(false), 2500)
  }

  function downloadBackup() {
    try {
      const backup = createPantryBackup(state)
      const blob = new Blob([backup], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `pantrylink-backup-${new Date().toISOString().slice(0, 10)}.json`
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setBackupError(false)
      setBackupMessage('Backup downloaded. Store it somewhere private; it contains all local records.')
    } catch (error) {
      setBackupError(true)
      setBackupMessage(error instanceof Error ? error.message : 'Backup could not be created.')
    }
  }

  async function restoreBackup(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    try {
      const restored = parsePantryBackup(await file.text())
      if (!window.confirm('Replace all records in this browser with the selected backup? This cannot be undone.')) return
      actions.restoreBackup(restored)
      setBackupError(false)
      setBackupMessage('Backup restored to this browser.')
    } catch (error) {
      setBackupError(true)
      setBackupMessage(error instanceof Error ? error.message : 'Backup could not be restored.')
    }
  }

  return (
    <>
      <PageHeader eyebrow="Administration" title="Settings & audit" description="Configure operational guardrails and review an immutable-style activity trail." />
      <div className="settings-grid">
        <Card><CardHeader title="Pantry configuration" description="Applies to this browser's local workspace" /><form onSubmit={submit}>
          {saved && <InlineAlert tone="success">Settings saved locally.</InlineAlert>}
          <Field label="Pantry name"><input value={settings.pantryName} onChange={(e) => setSettings({ ...settings, pantryName: e.target.value })} /></Field>
          <div className="form-grid">
            <Field label="Timezone"><select value={settings.timezone} onChange={(e) => setSettings({ ...settings, timezone: e.target.value })}><option>America/Chicago</option><option>America/New_York</option><option>America/Denver</option><option>America/Los_Angeles</option></select></Field>
            <Field label="Expiry warning (days)"><input type="number" min="1" max="90" value={settings.expiryWarningDays} onChange={(e) => setSettings({ ...settings, expiryWarningDays: Number(e.target.value) })} /></Field>
            <Field label="Slot duration (minutes)"><input type="number" min="10" max="120" step="5" value={settings.appointmentSlotMinutes} onChange={(e) => setSettings({ ...settings, appointmentSlotMinutes: Number(e.target.value) })} /></Field>
            <Field label="Slot capacity"><input type="number" min="1" max="20" value={settings.appointmentCapacity} onChange={(e) => setSettings({ ...settings, appointmentCapacity: Number(e.target.value) })} /></Field>
            <Field label="Visit interval (days)"><input type="number" min="0" max="90" value={settings.defaultVisitIntervalDays} onChange={(e) => setSettings({ ...settings, defaultVisitIntervalDays: Number(e.target.value) })} /></Field>
            <Field label="Theme"><select value={settings.theme} onChange={(e) => setSettings({ ...settings, theme: e.target.value as typeof settings.theme })}><option value="light">Light</option><option value="dark">Dark</option><option value="system">System</option></select></Field>
          </div><div className="dialog-actions"><Button type="submit"><Save /> Save settings</Button></div>
        </form></Card>
        <div className="settings-aside">
          <Card><CardHeader title="Data & privacy" /><div className="privacy-item"><ShieldCheck /><div><strong>Local-only persistence</strong><p>Records stay in localStorage. There is no server, user account, or network sync.</p></div></div><div className="privacy-item"><Database /><div><strong>Fictional demo records</strong><p>Seed records use aliases, reserved example domains, and fictional 555 numbers.</p></div></div>
            <div className="backup-tools">
              <strong>Local backup</strong>
              <p>Download a versioned copy or restore a trusted PantryLink backup. Files are unencrypted and include every record.</p>
              {backupMessage && <InlineAlert tone={backupError ? 'danger' : 'success'}>{backupMessage}</InlineAlert>}
              <Button variant="secondary" onClick={downloadBackup}><Download /> Download backup</Button>
              <Field label="Restore from backup" hint="Choose a PantryLink JSON backup. Restoring replaces this browser's records.">
                <input type="file" accept=".json,application/json" onChange={restoreBackup} />
              </Field>
            </div>
            <Button variant="danger" onClick={() => { if (window.confirm('Reset all local changes to the fictional demo data?')) actions.resetDemo() }}><RotateCcw /> Reset demo data</Button>
          </Card>
        </div>
      </div>
      <Card><CardHeader title="Audit trail" description="Newest activity first; local demo events can be reset with all data" /><div className="audit-list">
        {state.audit.map((event) => <div key={event.id}><span className="audit-line" /><span className="audit-dot" /><div><div className="audit-title"><strong>{event.action.replaceAll('_', ' ')}</strong><Badge>{event.entityType}</Badge></div><p>{event.summary}</p><small>{formatDate(event.occurredAt, true)} · {event.actor} · {event.entityId}</small></div></div>)}
      </div></Card>
    </>
  )
}
