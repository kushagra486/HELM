import { NextResponse } from 'next/server'
import { makeHub } from '@/lib/server'
export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try { return NextResponse.json(await makeHub().hub.importFromAccount((await params).id)) }
  catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 400 }) }
}
