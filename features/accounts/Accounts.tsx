import { CATALOG, MANUAL_ONLY, KEY_SERVICES } from '@/lib/catalog'
import { AddAccountForm, ImportButton, SyncAllButton, BackupNowButton } from '@/features/accounts/forms'
import { makeHub } from '@/lib/server'
export default async function Accounts() {
  const { store, hub } = makeHub(); const [accs, projects, log] = await Promise.all([store.listAccounts(), store.listProjects(), store.listLog()])
  const backups = await hub.listBackups().catch(() => null)
  const usage = backups === null ? null : await hub.storageUsage().catch(() => null)
  const syncLog = log.filter(l => l.kind.startsWith('sync:')).slice(0, 8)
  return (<><h1>Connected accounts</h1>
    <p className="muted">Link each account once with one token. Every project on it is imported automatically, and new projects are picked up every 6 hours. Add as many accounts per provider as you need. Use read-only tokens unless you want auto-redeploy.</p>
    <p><SyncAllButton /></p>
    <table><thead><tr><th>Provider</th><th>Label</th><th>Status</th><th>Projects</th><th></th></tr></thead><tbody>
      {accs.map(a => <tr key={a.id}><td>{a.provider}</td><td>{a.label}{a.canWrite && <span className="badge"> redeploy</span>}</td><td>{a.status === 'ok' ? 'OK' : <span className="err">Needs attention — token rejected</span>}</td><td>{projects.filter(p => p.hostAccountId === a.id || p.repoAccountId === a.id).length}</td><td><ImportButton id={a.id} /></td></tr>)}
    </tbody></table>{!accs.length && <p className="muted">Nothing connected yet.</p>}
    <h2>Connect an account</h2><AddAccountForm />
    <p className="muted">Railway needs an account or workspace token (not a project token). Cloudflare: a token with Zone, Pages and Workers read access finds domains, Pages and Workers; a narrower token still imports what it can see.</p>
    {syncLog.length > 0 && <><h2>Recent sync activity</h2><table><tbody>{syncLog.map(l => <tr key={l.id}><td>{l.at.slice(0, 16).replace('T', ' ')}</td><td>{l.kind === 'sync:failed' ? <span className="err">failed</span> : 'new'}</td><td>{l.detail}</td></tr>)}</tbody></table></>}
    <h2>Supported services</h2>
    <table><thead><tr><th>Service</th><th>Imports</th><th>Where to get the token</th></tr></thead><tbody>{CATALOG.map(c => <tr key={c.provider}><td>{c.name}</td><td>{c.imports}{c.note && <div className="muted">{c.note}</div>}</td><td className="muted">{c.where}</td></tr>)}</tbody></table>
    <p className="muted">No connector yet, so add by name and URL on the Dashboard (still monitored): {MANUAL_ONLY.join(', ')}. LLM/API keys with automatic status checks: {KEY_SERVICES.join(', ')}.</p>

    <h2>Storage & backups</h2>
    {backups === null ? <p className="muted">No storage connected. Set the <code>S3_*</code> variables to back up daily to any S3-compatible bucket (Cloudflare R2, Backblaze B2, Supabase Storage); see docs/DEPLOY.md.</p> : <>
      <p><BackupNowButton /> <span className="muted">Automatic daily at 01:00 UTC, newest 14 kept. Secrets stay encrypted in every backup.</span></p>
      {usage && <p className="muted">Storage used: {(usage.usedBytes / 1e6).toFixed(1)} MB of the 10 GB free tier ({((usage.usedBytes / 1e10) * 100).toFixed(2)}%). Alert at {(usage.warnBytes / 1e9).toFixed(0)} GB; uploads stop at {(usage.maxBytes / 1e9).toFixed(0)} GB.</p>}
      <table><tbody>{backups.slice(0, 14).map(b => <tr key={b.key}><td>{b.key}</td><td>{(b.size / 1024).toFixed(1)} KB</td><td className="muted">{b.modified.slice(0, 16).replace('T', ' ')}</td></tr>)}</tbody></table>
      {!backups.length && <p className="muted">Connected, no backups yet.</p>}</>}
  </>)
}
