'use client';
import { useEffect, useRef, useState } from 'react';
import { iceDone, mic, micError, mmss, newPeer, tone } from '@/lib/rtc';
import { HangIc } from './AdminCallButton';

type Call = { id: string; offer: string };
type St = 'ring' | 'join' | 'live' | 'done';
const TEAM = 'NOVAPROJE - CASMER DANIŞMANLIK';

/** Danışan paneli: ekip siteden aradığında çalar; danışan cevaplayınca tarayıcıdan sesli görüşme açılır. */
export default function ClientIncomingCall() {
  const [call, setCall] = useState<Call | null>(null), [st, setSt] = useState<St>('ring'), [msg, setMsg] = useState(''), [secs, setSecs] = useState(0), [muted, setMuted] = useState(false);
  const audio = useRef<HTMLAudioElement>(null), pc = useRef<RTCPeerConnection | null>(null), stream = useRef<MediaStream | null>(null);
  const timers = useRef<any[]>([]), stopTone = useRef<() => void>(() => {}), busy = useRef(false), seen = useRef(new Set<string>()), title = useRef('');
  const cur = useRef<Call | null>(null), stRef = useRef<St>('ring');
  const set = (s: St) => { stRef.current = s; setSt(s); };
  const cleanup = () => {
    timers.current.forEach((t) => { clearInterval(t); clearTimeout(t); }); timers.current = [];
    stopTone.current(); stopTone.current = () => {};
    stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null;
    pc.current?.close(); pc.current = null; if (title.current) { document.title = title.current; title.current = ''; }
  };
  const post = (body: any) => cur.current ? fetch(`/api/arama/${cur.current.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true }).then((r) => r.json()).catch(() => ({})) : Promise.resolve({});
  const close = () => { cleanup(); busy.current = false; cur.current = null; setCall(null); };
  const finish = (text: string, act?: string) => { if (act) post({ act }); cleanup(); setMsg(text); set('done'); timers.current.push(setTimeout(close, 5000)); };

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      if (!alive || busy.current || document.hidden) return;
      try {
        const r = await fetch('/api/arama', { cache: 'no-store' }); if (!r.ok) return;
        const c: Call | undefined = ((await r.json()).calls || []).find((x: Call) => !seen.current.has(x.id));
        if (c && !busy.current) {
          seen.current.add(c.id); busy.current = true; cur.current = c; setMsg(''); setSecs(0); setMuted(false); set('ring'); setCall(c);
          stopTone.current = tone('ring'); title.current = document.title; let f = false;
          timers.current.push(setInterval(() => { document.title = (f = !f) ? '📞 NOVAPROJE arıyor' : title.current; }, 1000));
          try { navigator.vibrate?.([400, 200, 400]); } catch {}
          timers.current.push(setInterval(async () => {
            if (stRef.current !== 'ring') return;
            const s = await (await fetch(`/api/arama/${c.id}`, { cache: 'no-store' })).json().catch(() => ({}));
            if (s.status && s.status !== 'ringing') finish('Arama sona erdi. Ekibimiz size tekrar ulaşacak.');
          }, 2000));
        }
      } catch {}
    };
    tick(); const t = setInterval(tick, 3000); const v = () => { if (!document.hidden) tick(); };
    document.addEventListener('visibilitychange', v);
    return () => { alive = false; clearInterval(t); document.removeEventListener('visibilitychange', v); cleanup(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function answer() {
    const c = cur.current; if (!c) return; stopTone.current(); set('join');
    try { stream.current = await mic(); } catch (e) { finish(micError(e), 'reject'); return; }
    try {
      const p = newPeer(audio.current!); pc.current = p;
      stream.current.getTracks().forEach((t) => p.addTrack(t, stream.current!));
      p.addEventListener('iceconnectionstatechange', () => {
        if (p.iceConnectionState === 'failed') finish('Bağlantı kurulamadı. Ekibimiz sizi telefonla arayacak.', 'failed');
        if (p.iceConnectionState === 'disconnected') timers.current.push(setTimeout(() => { if (p.iceConnectionState === 'disconnected') finish('Bağlantı koptu.', 'end'); }, 6000));
      });
      await p.setRemoteDescription({ type: 'offer', sdp: c.offer });
      await p.setLocalDescription(await p.createAnswer()); await iceDone(p);
      const r = await post({ act: 'answer', answer: p.localDescription!.sdp });
      if (!r.ok) { finish('Arama sona ermiş. Ekibimiz size tekrar ulaşacak.'); return; }
      set('live'); const t0 = Date.now(); timers.current.push(setInterval(() => setSecs(Math.round((Date.now() - t0) / 1000)), 1000));
      timers.current.push(setInterval(async () => {
        const s = await (await fetch(`/api/arama/${c.id}`, { cache: 'no-store' })).json().catch(() => ({}));
        if (s.status && s.status !== 'active') finish('Görüşme sona erdi. Teşekkür ederiz.');
      }, 2000));
    } catch { finish('Görüşme açılamadı.', 'failed'); }
  }
  const reject = () => finish('Aramayı reddettiniz. Uygun olduğunuzda "Beni arayın" ile yeni talep bırakabilirsiniz.', 'reject');
  const hang = () => finish('Görüşme sona erdi. Teşekkür ederiz.', 'end');
  const toggleMute = () => { const m = !muted; stream.current?.getAudioTracks().forEach((t) => (t.enabled = !m)); setMuted(m); };
  useEffect(() => { const bye = () => { if (stRef.current === 'live') post({ act: 'end' }); }; addEventListener('pagehide', bye); return () => removeEventListener('pagehide', bye); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <audio ref={audio} autoPlay playsInline />
      {call && (
        <div className="call-ov" role="alertdialog" aria-modal="true" aria-labelledby="in-t">
          <div className={`call-box s-${st}`}>
            <div className="call-av" aria-hidden="true"><img src="/img/revmark_big.webp" alt="" width={56} height={60} /><i /><i /></div>
            <p className="call-k">{st === 'ring' ? 'Siteden gelen arama' : 'Siteden sesli görüşme'}</p>
            <h2 id="in-t" className="call-t">{TEAM}</h2>
            <p className="call-s" role="status">{st === 'ring' ? 'Sizi arıyor…' : st === 'join' ? 'Bağlanıyor…' : st === 'live' ? <b>{mmss(secs)}</b> : msg}</p>
            {st === 'ring' && <div className="call-acts"><button type="button" className="call-c end" onClick={reject} aria-label="Reddet"><HangIc /></button><button type="button" className="call-c ok" onClick={answer} aria-label="Cevapla"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" /></svg></button></div>}
            {(st === 'live' || st === 'join') && <div className="call-acts">{st === 'live' && <button type="button" className={`call-c ${muted ? 'on' : ''}`} onClick={toggleMute} aria-pressed={muted}>{muted ? 'Sesi aç' : 'Sessiz'}</button>}<button type="button" className="call-c end" onClick={hang} aria-label="Görüşmeyi bitir"><HangIc /></button></div>}
            {st === 'done' && <div className="call-acts"><button type="button" className="btn btn-line" onClick={close}>Kapat</button></div>}
            {st === 'ring' && <p className="call-h">Görüşme internet üzerinden yapılır, ücret alınmaz.</p>}
          </div>
        </div>
      )}
    </>
  );
}
