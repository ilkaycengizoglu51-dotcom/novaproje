import { q } from '@/lib/db';
import { dt } from '@/lib/format';
import AdminCallButton from './AdminCallButton';
import { DoneBtn } from './CallReqDone';

/** Yönetim: danışanların "beni arayın" talepleri. */
export default async function CallRequests() {
  const rows = await q<any>(`SELECT r.id, r.client_id, r.slot, r.note, r.created_at, u.name, u.salutation, (SELECT p.name FROM projects p WHERE p.client_id = u.id ORDER BY p.id LIMIT 1) AS project
    FROM call_requests r JOIN users u ON u.id = r.client_id WHERE r.status = 'bekliyor' ORDER BY (r.slot = 'Şimdi müsaitim') DESC, r.created_at LIMIT 20`).catch(() => []);
  if (!rows.length) return null;
  return (
    <section className="card creq"><div className="card-head"><h2>Arama talepleri <span className="creq-n">{rows.length}</span></h2></div>
      <ul>{rows.map((r) => <li key={r.id} className={r.slot === 'Şimdi müsaitim' ? 'now' : ''}>
        <div className="creq-who"><b>{r.name}{r.salutation ? ` ${r.salutation}` : ''}</b><small>{r.project || 'Proje yok'} · {dt(r.created_at)}</small>{r.note && <p>“{r.note}”</p>}</div>
        <span className="creq-slot">{r.slot}</span>
        <div className="creq-act"><AdminCallButton clientId={r.client_id} name={r.name} sub={r.project} /><DoneBtn id={r.id} /></div>
      </li>)}</ul>
      <p className="hint">“Şimdi müsaitim” diyen danışanın paneli açıktır; siteden aradığınızda onda çalar. Görüşme tamamlanınca talep kendiliğinden kapanır.</p>
    </section>
  );
}
