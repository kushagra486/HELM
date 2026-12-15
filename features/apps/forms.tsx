'use client'
import { post, useAction } from '@/lib/client'

const KINDS = [['repo', 'Repo'], ['deployment', 'Deployment'], ['backend', 'Backend'], ['llm', 'AI service'], ['worker', 'Worker'], ['other', 'Other']]

export const AddAppForm = () => { const a = useAction(); return (
  <form className="row" onSubmit={e => { e.preventDefault(); const f = e.currentTarget; const d = new FormData(f); a.run(async () => { await post('/api/apps', { name: d.get('name'), notes: d.get('notes') }); f.reset() }) }}>
    <input name="name" placeholder="App name, e.g. Nova" required /><input name="notes" placeholder="Notes (optional)" /><button disabled={a.busy}>Add app</button>{a.err && <p className="err" role="alert">{a.err}</p>}</form>) }

export const AddLinkForm = ({ appId }: { appId: string }) => { const a = useAction(); return (
  <form className="row" onSubmit={e => { e.preventDefault(); const f = e.currentTarget; const d = new FormData(f); a.run(async () => { await post(`/api/apps/${appId}/links`, { kind: d.get('kind'), label: d.get('label'), url: d.get('url'), provider: d.get('provider') }); f.reset() }) }}>
    <select name="kind">{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select><input name="label" placeholder="Label" required /><input name="url" type="url" placeholder="Link (optional)" /><input name="provider" placeholder="Provider (optional)" /><button className="ghost" disabled={a.busy}>Add link</button>{a.err && <span className="err">{a.err}</span>}</form>) }

export const AssignProject = ({ projectId, apps }: { projectId: string; apps: { id: string; name: string }[] }) => { const a = useAction(); return (
  <select aria-label="Assign to an app" defaultValue="" disabled={a.busy} onChange={e => e.target.value && a.run(() => post(`/api/projects/${projectId}`, { appId: e.target.value }, 'PATCH'))}>
    <option value="">Assign to an app…</option>{apps.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>) }
