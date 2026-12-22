import { useState } from 'react';
import { isToss } from '../../platform';
import { api, session } from '../../data';
import { statementCsv } from '../../domain/documents';
import { kstMonth } from '../../domain/kst';
import { won } from '../../domain/fees';
import AccountCard from '../../components/AccountCard';
import { Link } from 'react-router-dom';
import { isNative, shareTextFile } from '../../data/native';
import { Icon, Skeleton, TabBar, dayLabel, ownerTabs, useData } from '../../components/ui';

/** 달마다 새로 시작해요: 다른 달 자료가 잠깐이라도 섞여 보이거나 내려받아지지 않게 */
function MonthDocs({ month }: { month: string }) {
  const rows = useData(() => api.wageStatement(session.storeId, month), [month]);
  const contracts = useData(() => api.storeContracts(session.storeId, month), [month]);
  const [all, setAll] = useState(false);
  const total = rows?.reduce((s, r) => s + r.totalWage, 0) ?? 0;

  function download() {
    if (!rows) return;
    const name = `일용근로소득_지급명세_${month}.csv`;
    if (isNative()) return void shareTextFile(name, '\uFEFF' + statementCsv(month, rows)); // 앱 안에서는 내려받기가 안 돼서 공유 창으로
    if (__TOSS__) return void import('../../data/toss').then((m) => m.saveTextFile(name, 'text/csv', '\uFEFF' + statementCsv(month, rows)));
    const blob = new Blob(['﻿' + statementCsv(month, rows)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
      <>
        <div className="card" style={{ border: 'none' }}>
          <div className="row"><b>근로계약서</b>{!!contracts?.length && <span className="pill sky">{contracts.length}건</span>}</div>
          <div className="small muted">확정하면 하루 근로계약서가 자동으로 만들어지고, 일하시는 분이 출근 전에 앱에서 동의해요.</div>
          {contracts?.length === 0 && <div className="small muted">이 달에 확정된 근무가 없어요.</div>}
          {contracts?.slice(0, all ? undefined : 5).map((c) => (
            <Link key={c.applicationId} to={`/contract/${c.applicationId}?r=owner`} className="row" style={{ borderTop: '1px solid var(--line)', paddingTop: 10, minHeight: 56, textDecoration: 'none' }}>
              <span><b>{dayLabel(c.date)} · {c.who} 님</b><span className="small muted" style={{ display: 'block' }}>{c.task} · {c.agreedAt ? '동의 완료' : '동의 전'}</span></span>
              <Icon name="chev" />
            </Link>
          ))}
          {!all && (contracts?.length ?? 0) > 5 && <button className="link" type="button" onClick={() => setAll(true)}>{contracts!.length - 5}건 더 보기</button>}
        </div>
        <div className="card" style={{ border: 'none' }}>
          <div className="row">
            <b>{Number(month.slice(5))}월 일용근로소득 지급명세서 자료</b>
          </div>
          {!rows && <Skeleton rows={1} />}
          {rows?.length === 0 && <div className="small muted">이 달에 완료된 근무가 없어요.</div>}
          {!!rows?.length && (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 15 }}>
                <thead><tr style={{ textAlign: 'left', borderBottom: '2px solid var(--line)' }}><th>성명</th><th>일수</th><th>지급액</th><th>원천세</th></tr></thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={`${r.seniorName}-${i}`} style={{ borderBottom: '1px solid var(--line)' }}>
                      <td>{r.seniorName}</td><td>{r.workDays}</td><td>{won(r.totalWage)}</td><td>{won(r.incomeTax + r.localTax)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {rows && <div className="small">인건비 합계 <b>{won(total)}</b> · 일당 15만 원 이하는 원천세가 없어요.</div>}
          <button className="ghost" type="button" onClick={download} disabled={!rows?.length}>엑셀(CSV)로 내려받기</button>
          <div className="small muted">다음 달 말일까지 홈택스에 내면 돼요. 인건비 비용 처리 근거가 돼요. (세무사 확인 전 참고용)</div>
          <div className="small muted">하루만 불러도 고용·산재보험 신고(근로내용확인신고)를 따로 해야 할 수 있어요. 보통 다음 달 15일까지예요. 2027년부터 고용보험 기준이 바뀌니 <a href="tel:15880075" style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>근로복지공단 1588-0075</a>에 확인해 주세요. 이 신고는 하루일손이 대신 해 드리지 않아요.</div>
        </div>
      </>
  );
}

export default function Docs() {
  const [month, setMonth] = useState(kstMonth());
  const store = useData(() => api.storeInfo(session.storeId), []);
  return (
    <div className="phone owner">
      <div className="top dusk">
        <div style={{ fontWeight: 700, opacity: 0.9, minHeight: 27 }}>{store?.name ?? ''}</div>
        <h1 style={{ fontSize: 30 }}>서류함</h1>
      </div>
      <div className="body">
        <label className="field">몇 월 서류를 볼까요?
          <input type="month" value={month} max={kstMonth()} onChange={(e) => { if (e.target.value) setMonth(e.target.value) }} />
        </label>
        <MonthDocs key={month} month={month} />
        <div className="section-title"><h2>내 계정</h2></div>
        <div className="card" style={{ padding: '6px 4px' }}>
          {([['/my-info?r=owner', '내 이름·연락처 고치기'], ['/o/store', '가게 정보 고치기'], ['/alarms?r=owner', isToss ? '알림' : '알림·휴대폰 알림 설정']] as const).map(([to, l]) => (
            <Link key={to} to={to} className="row" style={{ minHeight: 54, padding: '0 14px', textDecoration: 'none' }}><b>{l}</b><Icon name="chev" /></Link>
          ))}
        </div>
        <AccountCard role="owner" />
      </div>
      <TabBar items={ownerTabs} />
    </div>
  );
}
