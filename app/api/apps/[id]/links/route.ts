import { NextResponse } from 'next/server'
import { makeHub } from '@/lib/server'
const KINDS = ['repo', 'deployment', 'backend', 'llm', 'worker', 'other']
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const b = await req.json(); const label = String(b.label ?? '').trim().slice(0, 120)
  if (!KINDS.includes(b.kind) || !label) return NextResponse.json({ error: 'Pick a kind and give it a label' }, { status: 400 })
  if (b.url) { try { new URL(b.url) } catch { return NextResponse.json({ error: 'The link must be a full address, like https://example.com' }, { status: 400 }) } }
  return NextResponse.json(await makeHub().hub.addLink((await params).id, { kind: b.kind, label, url: b.url || undefined, provider: b.provider ? String(b.provider).slice(0, 40) : undefined }))
}
