'use client';
/* Tarayıcıdan tarayıcıya ses: ücretsiz STUN sunucuları, ICE toplama bitince tek seferde SDP gönderilir. */
export const ICE: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }, { urls: 'stun:stun.cloudflare.com:3478' }];
export function newPeer(audio: HTMLAudioElement) {
  const pc = new RTCPeerConnection({ iceServers: ICE });
  pc.ontrack = (e) => { audio.srcObject = e.streams[0]; audio.play().catch(() => {}); };
  return pc;
}
export function iceDone(pc: RTCPeerConnection, ms = 2500) {
  return new Promise<void>((res) => {
    if (pc.iceGatheringState === 'complete') return res();
    const t = setTimeout(res, ms);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
  });
}
export async function mic() {
  return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
}
export const micError = (e: any) => e?.name === 'NotAllowedError' ? 'Mikrofon izni verilmedi. Tarayıcı ayarlarından bu siteye mikrofon izni verip tekrar deneyin.'
  : e?.name === 'NotFoundError' ? 'Bu cihazda mikrofon bulunamadı.' : !navigator.mediaDevices ? 'Bu tarayıcı siteden aramayı desteklemiyor. Güncel Safari veya Chrome kullanın.' : 'Mikrofon açılamadı.';
/** Simple tones with WebAudio: 'ring' (incoming, for the team) or 'back' (ringback, for the caller). */
export function tone(kind: 'ring' | 'back') {
  let ctx: AudioContext | null = null, stop = false, timer: any;
  try { ctx = new (window.AudioContext || (window as any).webkitAudioContext)(); } catch { return () => {}; }
  const beep = (f: number[], len: number) => { if (!ctx || stop) return; const g = ctx.createGain(); g.gain.value = kind === 'ring' ? 0.12 : 0.05; g.connect(ctx.destination);
    f.forEach((hz) => { const o = ctx!.createOscillator(); o.frequency.value = hz; o.connect(g); o.start(); o.stop(ctx!.currentTime + len); }); };
  const loop = () => { if (stop) return; if (kind === 'ring') { beep([880], 0.18); setTimeout(() => beep([988], 0.18), 240); timer = setTimeout(loop, 1800); } else { beep([425], 1); timer = setTimeout(loop, 4000); } };
  ctx.resume().catch(() => {}); loop();
  return () => { stop = true; clearTimeout(timer); ctx?.close().catch(() => {}); };
}
export const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
