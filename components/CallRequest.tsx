'use client';
import { useState } from 'react';
import { CALL_SLOTS } from '@/lib/format';

/** Danışan: "Beni arayın" talebi bırakır; ekip siteden ya da telefonla geri döner. */
export default function CallRequest({ className = 'btn btn-line btn-sm', label = 'Beni arayın' }: { className?: string; label?: string }) {
  const [open, setOpen] = useState(false), [slot, setSlot] = useState(CALL_SLOTS[0]), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [done, setDone] = useState(false);
  const send = async () => {
    setBusy(true); setErr('');
    try {
      const r = await fetch('/api/arama-talebi', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slot, note }) });
      const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Talep gönderilemedi.');
      setDone(true);
    } catch (e: any) { setErr(e.message || 'Talep gönderilemedi.'); }
    setBusy(false);
  };
  const close = () => { setOpen(false); setDone(false); setNote(''); setErr(''); };
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" /></svg>{label}</button>
      {open && (
        <div className="call-ov" role="dialog" aria-modal="true" aria-labelledby="cr-t" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
          <div className="call-box cr">
            {done ? (<>
              <div className="call-av" aria-hidden="true"><img src="/img/revmark_big.webp" alt="" width={56} height={60} /></div>
              <p className="call-k">Talebiniz alındı</p>
              <h2 id="cr-t" className="call-t">Sizi arayacağız</h2>
              <p className="call-s">{slot === 'Şimdi müsaitim' ? 'Ekibimiz birazdan bu panel üzerinden sizi arayacak. Lütfen sayfayı açık tutun; arama gelince ekranınızda çalacak.' : `Ekibimiz sizi “${slot.toLocaleLowerCase('tr')}” arayacak. Arama bu panelden ya da telefonla gelebilir.`}</p>
              <div className="call-acts"><button type="button" className="btn btn-lime" onClick={close}>Tamam</button></div>
            </>) : (<>
              <p className="call-k">Arama talebi</p>
              <h2 id="cr-t" className="call-t">Sizi arayalım</h2>
              <p className="call-s">Ne zaman müsaitsiniz? Ekibimiz sizi bu panel üzerinden ücretsiz arayacak.</p>
              <div className="cr-slots" role="radiogroup" aria-label="Uygun zaman">{CALL_SLOTS.map((s) => <button key={s} type="button" role="radio" aria-checked={slot === s} className={slot === s ? 'on' : ''} onClick={() => setSlot(s)}>{s}</button>)}</div>
              <label className="cr-note"><span>Konu <small>(isteğe bağlı)</small></span><textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Örn. Ruhsat süreci hakkında konuşmak istiyorum." /></label>
              {err && <p className="cr-err" role="alert">{err}</p>}
              <div className="call-acts"><button type="button" className="btn btn-line" onClick={close}>Vazgeç</button><button type="button" className="btn btn-lime" onClick={send} disabled={busy}>{busy ? 'Gönderiliyor…' : 'Talebi gönder'}</button></div>
            </>)}
          </div>
        </div>
      )}
    </>
  );
}
