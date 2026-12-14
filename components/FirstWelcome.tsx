'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { markWelcomed } from '@/app/actions/client';

type Props = { name: string; title: string; memberNo: string; since: string; project?: string; stage: number; docs: number };
const STAGES = ['Tanışma ve belgeler', 'Proje çizimleri', 'Ruhsat ve hibe', 'Yapım', 'İşletmenin açılışı'];

export default function FirstWelcome({ name, title, memberNo, since, project, stage, docs }: Props) {
  const [open, setOpen] = useState(true), [out, setOut] = useState(false);
  const btn = useRef<HTMLAnchorElement>(null), sent = useRef(false);
  const done = () => { if (!sent.current) { sent.current = true; markWelcomed().catch(() => {}); } };
  const close = () => { done(); setOut(true); setTimeout(() => setOpen(false), 450); };
  useEffect(() => {
    if (!open) return; document.body.style.overflow = 'hidden';
    const t = setTimeout(() => btn.current?.focus({ preventScroll: true }), 1400);
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', k);
    return () => { clearTimeout(t); removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null;
  const leaves = Array.from({ length: 22 }, (_, i) => i);
  return (
    <div className={`fw ${out ? 'out' : ''}`} role="dialog" aria-modal="true" aria-labelledby="fw-t">
      <div className="fw-leaves" aria-hidden="true">{leaves.map((i) => <i key={i} style={{ ['--x' as any]: `${(i * 37) % 100}%`, ['--d' as any]: `${(i % 7) * 0.35}s`, ['--s' as any]: `${0.6 + ((i * 13) % 9) / 10}`, ['--r' as any]: `${(i * 47) % 360}deg`, ['--t' as any]: `${5 + (i % 5)}s` }} />)}</div>
      <div className="fw-box">
        <img className="fw-mark" src="/img/revmark_big.webp" alt="" width={72} height={78} />
        <p className="fw-kick">Aramıza hoş geldiniz</p>
        <h2 id="fw-t" className="fw-name">{name}{title && <span> {title}</span>}</h2>
        <p className="fw-lead">Arazinizden işletmenize uzanan bu yolculukta artık yalnız değilsiniz. Projenizin her adımını buradan izleyecek, sorularınızı tek dokunuşla ekibimize ileteceksiniz.</p>

        <div className="fw-card" aria-label="Danışan kartınız">
          <div className="fw-card-top"><img src="/img/revmark_big.webp" alt="" width={30} height={32} /><span>NOVAPROJE<small>Tarımsal Mühendislik</small></span><em>Danışan</em></div>
          <b className="fw-card-name">{name}{title ? ` ${title}` : ''}</b>
          <dl><div><dt>Danışan no</dt><dd>{memberNo}</dd></div><div><dt>Birlikte</dt><dd>{since}</dd></div>{project && <div className="wide"><dt>Proje</dt><dd>{project}</dd></div>}</dl>
        </div>

        <div className="fw-road" aria-label="Yolculuğunuz">
          <p className="fw-h">Yolculuğunuz</p>
          <ol>{STAGES.map((s, i) => <li key={s} className={i < stage ? 'ok' : i === stage ? 'now' : ''}><span>{i < stage ? '✓' : i + 1}</span>{s}{i === stage && <small>Buradasınız</small>}</li>)}</ol>
        </div>

        <div className="fw-act">
          {docs > 0
            ? <Link ref={btn} className="btn btn-lime" href="/panel/belgeler" onClick={done}>İlk adım: {docs} belgenizi yükleyin</Link>
            : <Link ref={btn} className="btn btn-lime" href="/panel/mesajlar" onClick={done}>Ekibimize merhaba deyin</Link>}
          <button type="button" className="btn btn-line" onClick={close}>Panelimi keşfedeyim</button>
        </div>
        <p className="fw-sign">Bize güvendiğiniz için teşekkür ederiz.<br /><b>NOVAPROJE - CASMER DANIŞMANLIK ekibi</b></p>
      </div>
    </div>
  );
}
