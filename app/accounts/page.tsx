import { makeHub } from '@/lib/server'
import { AddAccountForm, ImportButton } from '@/components/Forms'
export const dynamic = 'force-dynamic'
export default async function Accounts() {
  const { store } = makeHub(); const [accs, projects] = await Promise.all([store.listAccounts(), store.listProjects()])
  return (<><h1>Connected accounts</h1>
    <p className="muted">Add as many accounts per provider as you need (e.g. several Vercel or GitHub accounts). Use read-only tokens unless you want auto-redeploy.</p>
    <table><thead><tr><th>Provider</th><th>Label</th><th>Status</th><th>Projects</th><th></th></tr></thead><tbody>
      {accs.map(a => <tr key={a.id}><td>{a.provider}</td><td>{a.label}{a.canWrite && <span className="badge"> redeploy</span>}</td><td>{a.status === 'ok' ? 'OK' : <span className="err">Needs attention — token rejected</span>}</td><td>{projects.filter(p => p.hostAccountId === a.id || p.repoAccountId === a.id).length}</td><td><ImportButton id={a.id} /></td></tr>)}
    </tbody></table>{!accs.length && <p className="muted">Nothing connected yet.</p>}
    <h2>Connect an account</h2><AddAccountForm /></>)
}
