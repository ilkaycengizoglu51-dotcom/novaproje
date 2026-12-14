import { NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { CALL_SLOTS as SLOTS } from '@/lib/format';
export const dynamic = 'force-dynamic';
const H = { 'Cache-Control': 'no-store' };

/** Danışan: "beni arayın" talebi bırakır. Yönetici: talebi "arandı" olarak kapatır. */
export async function POST(req: Request) {
  const u = await getUser(); if (!u) return NextResponse.json({ error: 'Yetkisiz' }, { status: 401, headers: H });
  const b = await req.json().catch(() => ({}));
  if (u.role === 'admin') {
    const id = Number(b?.id); if (!id) return NextResponse.json({ error: 'Geçersiz' }, { status: 400, headers: H });
    await q(`UPDATE call_requests SET status = 'arandi', done_at = now(), done_by = $2 WHERE id = $1 AND status = 'bekliyor'`, [id, u.id]);
    return NextResponse.json({ ok: true }, { headers: H });
  }
  if (u.role !== 'client') return NextResponse.json({ error: 'Yetkisiz' }, { status: 403, headers: H });
  const slot = String(b?.slot || ''), note = String(b?.note || '').trim().slice(0, 500);
  if (!SLOTS.includes(slot)) return NextResponse.json({ error: 'Lütfen uygun zamanı seçin.' }, { status: 400, headers: H });
  const open = await one<{ n: number }>(`SELECT count(*)::int AS n FROM call_requests WHERE client_id = $1 AND status = 'bekliyor' AND created_at > now() - interval '10 minutes'`, [u.id]);
  if ((open?.n || 0) >= 3) return NextResponse.json({ error: 'Talebiniz zaten alındı. Ekibimiz sizi arayacak.' }, { status: 429, headers: H });
  await q(`UPDATE call_requests SET status = 'arandi', done_at = now() WHERE client_id = $1 AND status = 'bekliyor'`, [u.id]);
  await q('INSERT INTO call_requests (client_id, slot, note) VALUES ($1,$2,$3)', [u.id, slot, note || null]);
  await q(`INSERT INTO messages (client_id, sender, author, auto, body) VALUES ($1,'client',$2,TRUE,$3)`, [u.id, u.name, `📞 Arama talebi: ${slot}${note ? ` — ${note}` : ''}`]);
  return NextResponse.json({ ok: true }, { headers: H });
}
