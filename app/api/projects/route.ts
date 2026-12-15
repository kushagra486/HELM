import { NextResponse } from 'next/server'
import { makeHub } from '@/lib/server'
export async function GET() {
  return NextResponse.json(await makeHub().store.listProjects())
}
export async function POST(req: Request) {
  const b = await req.json()
  try { new URL(b.url) } catch { return NextResponse.json({ error: 'Enter a full URL, e.g. https://example.com' }, { status: 400 }) }
  return NextResponse.json(await makeHub().store.addProject({ name: String(b.name).slice(0, 80), url: b.url, notes: b.notes, autorecover: false }))
}
