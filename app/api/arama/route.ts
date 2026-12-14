import { NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { sweepCalls } from '@/lib/calls';
export const dynamic = 'force-dynamic';
const H = { 'Cache-Control': 'no-store' };

/** Ekip (yönetici) bir danışanı arar: WebRTC teklifiyle arama başlatılır. */
export async function POST(req: Request) {
  const u = await getUser(); if (!u || u.role !== 'admin') return NextResponse.json({ error: 'Yetkisiz' }, { status: 401, headers: H });
  const b = await req.json().catch(() => ({})); const offer = String(b?.offer || ''), cid = Number(b?.clientId);
  if (!offer.startsWith('v=0') || offer.length > 20000 || !cid) return NextResponse.json({ error: 'Geçersiz arama' }, { status: 400, headers: H });
  const c = await one(`SELECT id FROM users WHERE id = $1 AND role = 'client' AND active`, [cid]); if (!c) return NextResponse.json({ error: 'Danışan bulunamadı' }, { status: 404, headers: H });
  await q(`UPDATE calls SET status = 'ended', ended_at = now() WHERE client_id = $1 AND status = 'ringing'`, [cid]);
  const r = await one<{ id: string }>('INSERT INTO calls (client_id, offer, answered_by) VALUES ($1,$2,$3) RETURNING id', [cid, offer, u.id]);
  return NextResponse.json({ id: r!.id }, { headers: H });
}
/** Danışan: şu an kendisini çalan arama var mı? */
export async function GET() {
  const u = await getUser(); if (!u || u.role !== 'client') return NextResponse.json({ error: 'Yetkisiz' }, { status: 401, headers: H });
  await sweepCalls();
  const rows = await q(`SELECT id, offer FROM calls WHERE client_id = $1 AND status = 'ringing' ORDER BY created_at DESC LIMIT 1`, [u.id]);
  return NextResponse.json({ calls: rows }, { headers: H });
}
