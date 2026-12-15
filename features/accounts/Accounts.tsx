import { AddAccountForm, ImportButton, SyncAllButton } from '@/features/accounts/forms'
import { makeHub } from '@/lib/server'
export default async function Accounts() {
  const { store } = makeHub(); const [accs, projects, log] = await Promise.all([store.listAccounts(), store.listProjects(), store.listLog()])
  const syncLog = log.filter(l => l.kind.startsWith('sync:')).slice(0, 8)
  return (<><h1>Connected accounts</h1>
    <p className="muted">Link each account once with one token. Every project on it is imported automatically, and new projects are picked up every 6 hours. Add as many accounts per provider as you need. Use read-only tokens unless you want auto-redeploy.</p>
    <p><SyncAllButton /></p>
    <table><thead><tr><th>Provider</th><th>Label</th><th>Status</th><th>Projects</th><th></th></tr></thead><tbody>
      {accs.map(a => <tr key={a.id}><td>{a.provider}</td><td>{a.label}{a.canWrite && <span className="badge"> redeploy</span>}</td><td>{a.status === 'ok' ? 'OK' : <span className="err">Needs attention — token rejected</span>}</td><td>{projects.filter(p => p.hostAccountId === a.id || p.repoAccountId === a.id).length}</td><td><ImportButton id={a.id} /></td></tr>)}
    </tbody></table>{!accs.length && <p className="muted">Nothing connected yet.</p>}
    <h2>Connect an account</h2><AddAccountForm />
    <p className="muted">Railway needs an account or workspace token (not a project token). Cloudflare: a token with Zone, Pages and Workers read access finds domains, Pages and Workers; a narrower token still imports what it can see.</p>
    {syncLog.length > 0 && <><h2>Recent sync activity</h2><table><tbody>{syncLog.map(l => <tr key={l.id}><td>{l.at.slice(0, 16).replace('T', ' ')}</td><td>{l.kind === 'sync:failed' ? <span className="err">failed</span> : 'new'}</td><td>{l.detail}</td></tr>)}</tbody></table></>}</>)
}
