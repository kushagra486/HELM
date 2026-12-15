'use client'
import { post, useAction } from '@/lib/client'

export const AddProjectForm = () => { const a = useAction(); return (
  <form className="row" onSubmit={e => { e.preventDefault(); const f = e.currentTarget; const d = new FormData(f); a.run(async () => { await post('/api/projects', { name: d.get('name'), url: d.get('url') }); f.reset() }) }}>
    <input name="name" placeholder="Project name" required /><input name="url" type="url" placeholder="https://myapp.com" required /><button disabled={a.busy}>Add project</button>{a.err && <p className="err" role="alert">{a.err}</p>}</form>) }
