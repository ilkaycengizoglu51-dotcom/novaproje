'use client';
import { useEffect, useRef, useState } from 'react';
import { iceDone, mic, micError, mmss, newPeer, tone } from '@/lib/rtc';

type Call = { id: string; offer: string; name: string; salutation: string | null; project: string | null };
type St = 'ring' | 'join' | 'live' | 'done';

/** Yönetim panelinde: danışan siteden aradığında çalar; cevaplanınca tarayıcıdan sesli görüşme açılır. */
export default function IncomingCalls() {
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
  const finish = (text: string, act?: string) => { if (act) post({ act }); cleanup(); setMsg(text); set('done'); timers.current.push(setTimeout(close, 4000)); };

  // gelen aramaları yokla
  useEffect(() => {
    let alive = true;
    const tick = async () => {
      if (!alive || busy.current) return;
      try {
        const j = await (await fetch('/api/arama', { cache: 'no-store' })).json();
        const c: Call | undefined = (j.calls || []).find((x: Call) => !seen.current.has(x.id));
        if (c && !busy.current) {
          seen.current.add(c.id); busy.current = true; cur.current = c; setMsg(''); setSecs(0); setMuted(false); set('ring'); setCall(c);
          stopTone.current = tone('ring'); title.current = document.title; let f = false;
          timers.current.push(setInterval(() => { document.title = (f = !f) ? `📞 ${c.name} arıyor` : title.current; }, 1000));
          try { if ('Notification' in window && Notification.permission === 'granted') new Notification(`${c.name} siteden arıyor`, { body: c.project || 'NOVAPROJE danışanı', tag: c.id }); } catch {}
          // arayan vazgeçerse ya da süre dolarsa kapan
          timers.current.push(setInterval(async () => {
            if (stRef.current !== 'ring') return;
            const s = await (await fetch(`/api/arama/${c.id}`, { cache: 'no-store' })).json().catch(() => ({}));
            if (s.status && s.status !== 'ringing') finish('Arayan kapattı. Cevapsız arama mesajlara düştü.');
          }, 2000));
        }
      } catch {}
    };
    tick(); const t = setInterval(tick, 3000);
    try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {}); } catch {}
    return () => { alive = false; clearInterval(t); cleanup(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function answer() {
    const c = cur.current; if (!c) return; stopTone.current(); set('join');
    try { stream.current = await mic(); } catch (e) { finish(micError(e), 'reject'); return; }
    try {
      const p = newPeer(audio.current!); pc.current = p;
      stream.current.getTracks().forEach((t) => p.addTrack(t, stream.current!));
      p.addEventListener('iceconnectionstatechange', () => {
        if (p.iceConnectionState === 'failed') finish('Bağlantı kurulamadı (ağ engeli). Danışanı telefonla arayın.', 'failed');
        if (p.iceConnectionState === 'disconnected') timers.current.push(setTimeout(() => { if (p.iceConnectionState === 'disconnected') finish('Bağlantı koptu.', 'end'); }, 6000));
      });
      await p.setRemoteDescription({ type: 'offer', sdp: c.offer });
      await p.setLocalDescription(await p.createAnswer()); await iceDone(p);
      const r = await post({ act: 'answer', answer: p.localDescription!.sdp });
      if (!r.ok) { finish('Arama artık geçerli değil.'); return; }
      set('live'); const t0 = Date.now(); timers.current.push(setInterval(() => setSecs(Math.round((Date.now() - t0) / 1000)), 1000));
      timers.current.push(setInterval(async () => {
        const s = await (await fetch(`/api/arama/${c.id}`, { cache: 'no-store' })).json().catch(() => ({}));
        if (s.status && s.status !== 'active') finish('Danışan görüşmeyi bitirdi.');
      }, 2000));
    } catch { finish('Görüşme açılamadı.', 'failed'); }
  }
  const reject = () => finish('Arama reddedildi. Cevapsız arama mesajlara düştü.', 'reject');
  const hang = () => finish('Görüşme sona erdi. Özet danışanın mesajlarına eklendi.', 'end');
  const toggleMute = () => { const m = !muted; stream.current?.getAudioTracks().forEach((t) => (t.enabled = !m)); setMuted(m); };

  useEffect(() => { const bye = () => { if (stRef.current === 'live') post({ act: 'end' }); }; addEventListener('pagehide', bye); return () => removeEventListener('pagehide', bye); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <audio ref={audio} autoPlay playsInline />
      {call && (
        <div className="call-ov" role="alertdialog" aria-modal="true" aria-labelledby="in-t">
          <div className={`call-box s-${st}`}>
            <div className="call-av init" aria-hidden="true"><span>{call.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}</span><i /><i /></div>
            <p className="call-k">{st === 'ring' ? 'Siteden gelen arama' : 'Siteden sesli görüşme'}</p>
            <h2 id="in-t" className="call-t">{call.name.split(' ')[0]}{call.salutation ? ` ${call.salutation}` : ''}</h2>
            {call.project && <p className="call-p">{call.project}</p>}
            <p className="call-s" role="status">{st === 'ring' ? 'Arıyor…' : st === 'join' ? 'Bağlanıyor…' : st === 'live' ? <b>{mmss(secs)}</b> : msg}</p>
            {st === 'ring' && <div className="call-acts"><button type="button" className="call-c end" onClick={reject} aria-label="Reddet"><svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true"><path d="M12 9c-1.6 0-3.2.3-4.6.7v3.1c0 .4-.2.7-.6.9-1 .5-1.9 1.1-2.6 1.8-.2.2-.4.3-.7.3s-.5-.1-.7-.3L.3 13c-.2-.2-.3-.4-.3-.7s.1-.5.3-.7C3.3 8.8 7.4 7 12 7s8.7 1.8 11.7 4.6c.2.2.3.4.3.7s-.1.5-.3.7l-2.5 2.5c-.2.2-.4.3-.7.3s-.5-.1-.7-.3c-.8-.7-1.7-1.3-2.6-1.8-.3-.2-.6-.5-.6-.9V9.7C15.2 9.3 13.6 9 12 9z" /></svg></button><button type="button" className="call-c ok" onClick={answer} aria-label="Cevapla"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" /></svg></button></div>}
            {(st === 'live' || st === 'join') && <div className="call-acts">{st === 'live' && <button type="button" className={`call-c ${muted ? 'on' : ''}`} onClick={toggleMute} aria-pressed={muted}>{muted ? 'Sesi aç' : 'Sessiz'}</button>}<button type="button" className="call-c end" onClick={hang} aria-label="Görüşmeyi bitir"><svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true"><path d="M12 9c-1.6 0-3.2.3-4.6.7v3.1c0 .4-.2.7-.6.9-1 .5-1.9 1.1-2.6 1.8-.2.2-.4.3-.7.3s-.5-.1-.7-.3L.3 13c-.2-.2-.3-.4-.3-.7s.1-.5.3-.7C3.3 8.8 7.4 7 12 7s8.7 1.8 11.7 4.6c.2.2.3.4.3.7s-.1.5-.3.7l-2.5 2.5c-.2.2-.4.3-.7.3s-.5-.1-.7-.3c-.8-.7-1.7-1.3-2.6-1.8-.3-.2-.6-.5-.6-.9V9.7C15.2 9.3 13.6 9 12 9z" /></svg></button></div>}
            {st === 'done' && <div className="call-acts"><button type="button" className="btn btn-line" onClick={close}>Kapat</button></div>}
          </div>
        </div>
      )}
    </>
  );
}
