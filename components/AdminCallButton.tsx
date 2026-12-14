'use client';
import { useEffect, useRef, useState } from 'react';
import { iceDone, mic, micError, mmss, newPeer, tone } from '@/lib/rtc';

type St = 'idle' | 'start' | 'ring' | 'live' | 'done';
const RING_MS = 45000;
const PhoneIc = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" /></svg>;
export const HangIc = () => <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true"><path d="M12 9c-1.6 0-3.2.3-4.6.7v3.1c0 .4-.2.7-.6.9-1 .5-1.9 1.1-2.6 1.8-.2.2-.4.3-.7.3s-.5-.1-.7-.3L.3 13c-.2-.2-.3-.4-.3-.7s.1-.5.3-.7C3.3 8.8 7.4 7 12 7s8.7 1.8 11.7 4.6c.2.2.3.4.3.7s-.1.5-.3.7l-2.5 2.5c-.2.2-.4.3-.7.3s-.5-.1-.7-.3c-.8-.7-1.7-1.3-2.6-1.8-.3-.2-.6-.5-.6-.9V9.7C15.2 9.3 13.6 9 12 9z" /></svg>;

/** Yönetim paneli: danışanı siteden (internet üzerinden, ücretsiz) arar. Danışanın paneli açıksa onda çalar. */
export default function AdminCallButton({ clientId, name, sub, className = 'btn btn-ink btn-sm', label = 'Siteden ara' }: { clientId: number; name: string; sub?: string | null; className?: string; label?: string }) {
  const [st, setSt] = useState<St>('idle'), [msg, setMsg] = useState(''), [secs, setSecs] = useState(0), [muted, setMuted] = useState(false);
  const audio = useRef<HTMLAudioElement>(null), pc = useRef<RTCPeerConnection | null>(null), stream = useRef<MediaStream | null>(null);
  const id = useRef(''), timers = useRef<any[]>([]), stopTone = useRef<() => void>(() => {}), stRef = useRef<St>('idle');
  const set = (s: St) => { stRef.current = s; setSt(s); };
  const cleanup = () => {
    timers.current.forEach((t) => { clearInterval(t); clearTimeout(t); }); timers.current = [];
    stopTone.current(); stopTone.current = () => {};
    stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null;
    pc.current?.close(); pc.current = null;
  };
  const send = (act: string) => id.current ? fetch(`/api/arama/${id.current}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ act }), keepalive: true }).catch(() => {}) : undefined;
  const finish = (text: string, act?: string) => { if (act) send(act); cleanup(); setMsg(text); set('done'); };
  const NOPE = 'Danışan cevap vermedi. Panelinin açık olmadığı anlaşılıyor; mesajlarına "ulaşılamadı" notu düştü. Telefonla aramayı deneyin.';

  async function start() {
    setMsg(''); setSecs(0); setMuted(false); id.current = ''; set('start');
    try { stream.current = await mic(); } catch (e) { finish(micError(e)); return; }
    try {
      const p = newPeer(audio.current!); pc.current = p;
      stream.current.getTracks().forEach((t) => p.addTrack(t, stream.current!));
      p.addEventListener('iceconnectionstatechange', () => {
        if (p.iceConnectionState === 'failed') finish('Bağlantı kurulamadı (ağ engeli). Danışanı telefonla arayın.', 'failed');
        if (p.iceConnectionState === 'disconnected') timers.current.push(setTimeout(() => { if (p.iceConnectionState === 'disconnected') finish('Bağlantı koptu.', 'end'); }, 6000));
      });
      await p.setLocalDescription(await p.createOffer()); await iceDone(p);
      const r = await fetch('/api/arama', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clientId, offer: p.localDescription!.sdp }) });
      const j = await r.json(); if (!r.ok || !j.id) throw new Error(j.error || 'başlatılamadı');
      id.current = j.id; set('ring'); stopTone.current = tone('back');
      timers.current.push(setTimeout(() => { if (stRef.current === 'ring') finish(NOPE, 'end'); }, RING_MS));
      timers.current.push(setInterval(async () => {
        try {
          const s = await (await fetch(`/api/arama/${id.current}`, { cache: 'no-store' })).json();
          if (s.status === 'active' && s.answer && stRef.current === 'ring' && pc.current) {
            await pc.current.setRemoteDescription({ type: 'answer', sdp: s.answer });
            stopTone.current(); set('live'); const t0 = Date.now(); timers.current.push(setInterval(() => setSecs(Math.round((Date.now() - t0) / 1000)), 1000));
          } else if (s.status === 'ended') finish('Danışan görüşmeyi bitirdi. Özet mesajlarına eklendi.');
          else if (s.status === 'rejected') finish('Danışan şu an müsait değil, aramayı reddetti.');
          else if (s.status === 'missed') finish(NOPE);
          else if (s.status === 'failed') finish('Bağlantı kurulamadı (ağ engeli). Danışanı telefonla arayın.');
        } catch {}
      }, 1500));
    } catch { finish('Arama başlatılamadı. Lütfen tekrar deneyin.', 'end'); }
  }
  const hang = () => finish(stRef.current === 'live' ? 'Görüşme sona erdi. Özet danışanın mesajlarına eklendi.' : 'Arama iptal edildi.', 'end');
  const toggleMute = () => { const m = !muted; stream.current?.getAudioTracks().forEach((t) => (t.enabled = !m)); setMuted(m); };
  useEffect(() => {
    const bye = () => { if (stRef.current === 'ring' || stRef.current === 'live') send('end'); };
    addEventListener('pagehide', bye); return () => { removeEventListener('pagehide', bye); bye(); cleanup(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const open = st !== 'idle';
  return (
    <>
      <button type="button" className={className} onClick={start} disabled={open}><PhoneIc />{label}</button>
      <audio ref={audio} autoPlay playsInline />
      {open && (
        <div className="call-ov" role="dialog" aria-modal="true" aria-labelledby={`call-t-${clientId}`}>
          <div className={`call-box s-${st}`}>
            <div className="call-av init" aria-hidden="true"><span>{name.split(' ').map((w) => w[0]).slice(0, 2).join('')}</span><i /><i /></div>
            <p className="call-k">Siteden sesli arama</p>
            <h2 id={`call-t-${clientId}`} className="call-t">{name}</h2>
            {sub && <p className="call-p">{sub}</p>}
            <p className="call-s" role="status">{st === 'start' ? 'Mikrofon açılıyor…' : st === 'ring' ? 'Çalıyor…' : st === 'live' ? <b>{mmss(secs)}</b> : msg}</p>
            {st === 'done'
              ? <div className="call-acts"><button type="button" className="btn btn-line" onClick={() => set('idle')}>Kapat</button></div>
              : <div className="call-acts">{st === 'live' && <button type="button" className={`call-c ${muted ? 'on' : ''}`} onClick={toggleMute} aria-pressed={muted}>{muted ? 'Sesi aç' : 'Sessiz'}</button>}<button type="button" className="call-c end" onClick={hang} aria-label="Aramayı bitir"><HangIc /></button></div>}
            {st === 'ring' && <p className="call-h">Danışanın paneli açıksa onda çalar. 45 saniye içinde cevap gelmezse arama kapanır.</p>}
          </div>
        </div>
      )}
    </>
  );
}
