import { NextResponse } from 'next/server'
import { requireOwner } from '@/lib/auth'
import { makeHub } from '@/lib/server'
export async function GET(req: Request) {
  if (!(await requireOwner())) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  return NextResponse.json(await makeHub().hub.listSecrets(new URL(req.url).searchParams.get('projectId') ?? undefined))
}
export async function POST(req: Request) {
  if (!(await requireOwner())) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  const b = await req.json()
  return NextResponse.json(await makeHub().hub.addSecret({ projectId: b.projectId, name: String(b.name).slice(0, 80), service: String(b.service).toLowerCase().slice(0, 40), value: String(b.value), expiresAt: b.expiresAt || undefined }))
}
