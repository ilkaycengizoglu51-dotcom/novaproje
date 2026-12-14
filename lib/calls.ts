import { one, q } from './db';
/* Siteden arama: NOVAPROJE ekibi danışanı arar. Danışan yalnızca arama talebi bırakır. */
const RING_SECONDS = 45;
const dur = (s: number) => { const m = Math.floor(s / 60), r = Math.round(s % 60); return m ? `${m} dk ${r} sn` : `${r} sn`; };
const MISSED = '📞 NOVAPROJE ekibi sizi siteden aradı, ulaşılamadı. Uygun olduğunuzda panelden yeni bir arama talebi bırakabilirsiniz.';
async function note(clientId: number, body: string) {
  await q(`INSERT INTO messages (client_id, sender, author, auto, body, read_at) VALUES ($1,'admin','NOVAPROJE Asistan',TRUE,$2,NULL)`, [clientId, body]);
}
/** Cevaplanmayan aramalar süre dolunca "cevapsız" olur. */
export async function sweepCalls() {
  const gone = await q<{ client_id: number }>(`UPDATE calls SET status = 'missed', ended_at = now() WHERE status = 'ringing' AND created_at < now() - interval '${RING_SECONDS} seconds' RETURNING client_id`);
  for (const g of gone) await note(g.client_id, MISSED);
  await q(`UPDATE calls SET status = 'failed', ended_at = now() WHERE status = 'active' AND answered_at < now() - interval '4 hours'`);
}
/** Aramayı bir kez kapatır, danışanın mesajlarına kısa bir not düşer. */
export async function finishCall(id: string, how: 'ended' | 'rejected' | 'failed', by?: number) {
  const c = await one<{ client_id: number; status: string; secs: number | null }>(`UPDATE calls SET status = CASE WHEN status = 'active' AND $2::text <> 'failed' THEN 'ended' WHEN status = 'ringing' AND $2::text = 'ended' THEN 'missed' ELSE $2::text END, ended_at = now()
    WHERE id = $1 AND status IN ('ringing','active') RETURNING client_id, status, EXTRACT(EPOCH FROM (now() - answered_at))::float AS secs`, [id, how]);
  if (!c) return null;
  if (c.status === 'ended') {
    await note(c.client_id, `📞 Siteden sesli görüşme yapıldı · ${dur(c.secs || 0)}`);
    await q(`UPDATE call_requests SET status = 'arandi', done_at = now(), done_by = $2 WHERE client_id = $1 AND status = 'bekliyor'`, [c.client_id, by ?? null]);
  } else if (c.status === 'failed') await note(c.client_id, '📞 NOVAPROJE ekibi sizi siteden aradı, bağlantı kurulamadı. Sizi telefonla arayacağız.');
  else await note(c.client_id, MISSED);
  return c.status;
}
export const RING = RING_SECONDS;
