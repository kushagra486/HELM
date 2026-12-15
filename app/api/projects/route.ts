import { NextResponse } from 'next/server'
import { requireOwner } from '@/lib/auth'
import { makeHub } from '@/lib/server'
export async function GET() {
  if (!(await requireOwner())) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  return NextResponse.json(await makeHub().store.listProjects())
}
export async function POST(req: Request) {
  if (!(await requireOwner())) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  const b = await req.json()
  try { new URL(b.url) } catch { return NextResponse.json({ error: 'Enter a full URL, e.g. https://example.com' }, { status: 400 }) }
  return NextResponse.json(await makeHub().store.addProject({ name: String(b.name).slice(0, 80), url: b.url, notes: b.notes, autorecover: false }))
}
