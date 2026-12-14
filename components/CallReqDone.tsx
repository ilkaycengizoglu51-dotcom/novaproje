'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
export function DoneBtn({ id }: { id: number }) {
  const r = useRouter(), [b, setB] = useState(false);
  return <button type="button" className="btn btn-ghost2 btn-sm" disabled={b} onClick={async () => { setB(true); await fetch('/api/arama-talebi', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) }).catch(() => {}); r.refresh(); }}>Arandı</button>;
}
