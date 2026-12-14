import { NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { finishCall, sweepCalls } from '@/lib/calls';
export const dynamic = 'force-dynamic';
const H = { 'Cache-Control': 'no-store' };
const uuid = /^[0-9a-f-]{36}$/;

async function load(id: string) {
  const u = await getUser(); if (!u || !uuid.test(id)) return { u: null, c: null };
  const c = await one<any>('SELECT id, client_id, status, answer FROM calls WHERE id = $1', [id]);
  if (!c || (u.role === 'client' ? c.client_id !== u.id : u.role !== 'admin')) return { u: null, c: null };
  return { u, c };
}
export async function GET(_: Request, { params }: { params: { id: string } }) {
  await sweepCalls();
  const { u, c } = await load(params.id); if (!u) return NextResponse.json({ error: 'Bulunamadı' }, { status: 404, headers: H });
  return NextResponse.json({ status: c.status, answer: u.role === 'admin' ? c.answer : undefined }, { headers: H });
}
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const { u, c } = await load(params.id); if (!u) return NextResponse.json({ error: 'Bulunamadı' }, { status: 404, headers: H });
  const b = await req.json().catch(() => ({})); const act = String(b?.act || '');
  if (act === 'answer') {
    if (u.role !== 'client') return NextResponse.json({ error: 'Yetkisiz' }, { status: 403, headers: H });
    const sdp = String(b?.answer || ''); if (!sdp.startsWith('v=0') || sdp.length > 20000) return NextResponse.json({ error: 'Geçersiz' }, { status: 400, headers: H });
    const r = await q(`UPDATE calls SET status = 'active', answer = $2, answered_at = now() WHERE id = $1 AND status = 'ringing' RETURNING id`, [c.id, sdp]);
    return NextResponse.json({ ok: r.length > 0, status: r.length ? 'active' : c.status }, { headers: H });
  }
  if (act === 'reject' && u.role === 'client') return NextResponse.json({ status: await finishCall(c.id, 'rejected') }, { headers: H });
  if (act === 'failed') return NextResponse.json({ status: await finishCall(c.id, 'failed') }, { headers: H });
  if (act === 'end') return NextResponse.json({ status: await finishCall(c.id, 'ended', u.role === 'admin' ? u.id : undefined) }, { headers: H });
  return NextResponse.json({ error: 'Geçersiz işlem' }, { status: 400, headers: H });
}
