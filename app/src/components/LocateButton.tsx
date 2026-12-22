import { useState } from 'react';
import { locateToSave } from '../data/position';
import { toKorean } from '../data/errors';
import type { LatLng } from '../domain/geo';
import { Icon } from './ui';

/** 지금 있는 곳을 가게·현장 위치로 저장하는 버튼. 찾는 동안과 실패한 까닭을 버튼 바로 아래 보여 줘요 */
export default function LocateButton({ saved, label, onFound }: { saved: boolean; label: string; onFound: (p: LatLng) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function find() {
    setBusy(true);
    setErr('');
    try {
      onFound(await locateToSave());
    } catch (e) {
      setErr(toKorean(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button className="ghost" type="button" disabled={busy} onClick={find} style={saved ? { borderColor: 'var(--owner)', background: 'var(--owner-tint)' } : undefined}>
        <Icon name="pin" />{busy ? '위치를 찾는 중이에요…' : label}
      </button>
      {err && <p role="alert" className="err small" style={{ margin: 0 }}>{err}</p>}
    </>
  );
}
