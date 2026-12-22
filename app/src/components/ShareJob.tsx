import { useState } from 'react';
import type { Job } from '../domain/types';
import { jobPay, won } from '../domain/fees';
import { isNative } from '../data/native';
import { isToss } from '../platform';
import { timeRange } from './ui';

const HOME = 'https://zeronine2093-source.github.io/gamjailson/play/';

/** 내일 읽어도 맞게 '오늘' 대신 날짜로 적어요 */
const fullDate = (date: string) => {
  const d = new Date(`${date}T00:00:00`);
  return `${d.getMonth() + 1}월 ${d.getDate()}일(${'일월화수목금토'[d.getDay()]})`;
};

export const shareText = (job: Job, storeName: string, address: string) =>
  [`[하루일손] ${storeName} · ${job.task} ${job.headcount}명 구해요`, `${fullDate(job.date)} ${timeRange(job.start, job.end)}`, `받는 돈 ${won(jobPay(job))} (시급 ${won(job.hourlyWage)})`, `일하는 곳: ${address}`].join('\n');

/** 공고를 카톡·문자로 알리기. 토스 안에서는 바깥 주소를 보내면 안 돼서 보이지 않아요 */
export default function ShareJob({ job, storeName, address, label, owner }: { job: Job; storeName: string; address: string; label: string; owner?: boolean }) {
  const [note, setNote] = useState('');
  if (isToss) return null;
  const c = owner ? 'var(--owner)' : 'var(--main)';
  async function send() {
    setNote('');
    const url = `${isNative() || location.protocol !== 'https:' ? HOME : location.origin + location.pathname}#/s/jobs/${job.id}`;
    const text = shareText(job, storeName, address);
    try {
      if (isNative()) await (await import('@capacitor/share')).Share.share({ text, url });
      else if (navigator.share) await navigator.share({ text, url });
      else {
        await navigator.clipboard.writeText(`${text}\n${url}`);
        setNote('공고 내용을 복사했어요. 카톡이나 문자에 붙여 넣어 주세요.');
      }
    } catch (e) {
      // 공유 창을 그냥 닫은 건 오류가 아니에요
      if ((e as Error).name !== 'AbortError' && !/cancel/i.test((e as Error).message)) setNote('공유 창을 못 열었어요. 화면을 캡처해서 보내 주세요.');
    }
  }
  return (
    <>
      <button className="ghost" type="button" onClick={send} style={{ borderColor: c, color: c }}>{label}</button>
      {note && <div className="small" role="status" style={{ fontWeight: 700 }}>{note}</div>}
    </>
  );
}
