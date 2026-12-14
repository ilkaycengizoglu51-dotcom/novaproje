import { one, q } from './db';
const RING_SECONDS = 45;
const dur = (s: number) => { const m = Math.floor(s / 60), r = Math.round(s % 60); return m ? `${m} dk ${r} sn` : `${r} sn`; };
async function note(clientId: number, sender: 'client' | 'admin', author: string, body: string) {
  await q(`INSERT INTO messages (client_id, sender, author, auto, body) VALUES ($1,$2,$3,TRUE,$4)`, [clientId, sender, author, body]);
}
/** Unanswered calls older than the ring window become missed, and leave a note in the client's message thread. */
export async function sweepCalls() {
  const gone = await q<{ client_id: number; name: string }>(`UPDATE calls c SET status = 'missed', ended_at = now() FROM users u
    WHERE u.id = c.client_id AND c.status = 'ringing' AND c.created_at < now() - interval '${RING_SECONDS} seconds' RETURNING c.client_id, u.name`);
  for (const g of gone) await note(g.client_id, 'client', g.name, '📞 Siteden arama yaptı, cevaplanamadı. Lütfen geri dönüş yapın.');
  await q(`UPDATE calls SET status = 'failed', ended_at = now() WHERE status = 'active' AND answered_at < now() - interval '4 hours'`);
}
/** Ends a call once; writes a short summary into the client's thread. */
export async function finishCall(id: string, how: 'ended' | 'rejected' | 'failed' | 'missed') {
  const c = await one<{ client_id: number; status: string; secs: number | null; name: string }>(`UPDATE calls c SET status = CASE WHEN c.status = 'active' AND $2::text <> 'failed' THEN 'ended' WHEN c.status = 'ringing' AND $2::text = 'ended' THEN 'missed' ELSE $2::text END, ended_at = now()
    FROM users u WHERE u.id = c.client_id AND c.id = $1 AND c.status IN ('ringing','active')
    RETURNING c.client_id, c.status, EXTRACT(EPOCH FROM (now() - c.answered_at))::float AS secs, u.name`, [id, how]);
  if (!c) return null;
  if (c.status === 'ended') await note(c.client_id, 'admin', 'NOVAPROJE Asistan', `📞 Siteden sesli görüşme yapıldı · ${dur(c.secs || 0)}`);
  else if (c.status === 'missed' || c.status === 'rejected') await note(c.client_id, 'client', c.name, '📞 Siteden arama yaptı, cevaplanamadı. Lütfen geri dönüş yapın.');
  else if (c.status === 'failed') await note(c.client_id, 'client', c.name, '📞 Siteden arama yaptı, bağlantı kurulamadı. Lütfen geri dönüş yapın.');
  return c.status;
}
export const RING = RING_SECONDS;
