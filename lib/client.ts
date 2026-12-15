'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'

export const post = async (url: string, body: unknown, method = 'POST') => {
  const r = await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? 'Request failed'); return j
}
export const useAction = () => { const r = useRouter(); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  return { err, busy, run: async (fn: () => Promise<unknown>) => { setErr(''); setBusy(true); try { await fn(); r.refresh() } catch (e) { setErr((e as Error).message) } finally { setBusy(false) } } } }
