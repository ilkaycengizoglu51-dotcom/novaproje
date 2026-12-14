import { NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { sweepCalls } from '@/lib/calls';
export const dynamic = 'force-dynamic';
const H = { 'Cache-Control': 'no-store' };

/** Client starts a call with its WebRTC offer. */
export async function POST(req: Request) {
  const u = await getUser(); if (!u || u.role !== 'client') return NextResponse.json({ error: 'Yetkisiz' }, { status: 401, headers: H });
  const b = await req.json().catch(() => ({})); const offer = String(b?.offer || '');
  if (!offer.startsWith('v=0') || offer.length > 20000) return NextResponse.json({ error: 'Geçersiz arama' }, { status: 400, headers: H });
  await q(`UPDATE calls SET status = 'ended', ended_at = now() WHERE client_id = $1 AND status = 'ringing'`, [u.id]);
  const c = await one<{ id: string }>('INSERT INTO calls (client_id, offer) VALUES ($1,$2) RETURNING id', [u.id, offer]);
  return NextResponse.json({ id: c!.id }, { headers: H });
}
/** Admin: calls ringing right now. */
export async function GET() {
  const u = await getUser(); if (!u || u.role !== 'admin') return NextResponse.json({ error: 'Yetkisiz' }, { status: 401, headers: H });
  await sweepCalls();
  const rows = await q(`SELECT c.id, c.offer, c.created_at, u.name, u.salutation, (SELECT p.name FROM projects p WHERE p.client_id = u.id ORDER BY p.id LIMIT 1) AS project
    FROM calls c JOIN users u ON u.id = c.client_id WHERE c.status = 'ringing' ORDER BY c.created_at`);
  return NextResponse.json({ calls: rows }, { headers: H });
}
