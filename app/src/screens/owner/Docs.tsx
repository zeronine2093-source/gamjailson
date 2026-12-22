import { useState } from 'react';
import { api, session } from '../../data';
import { statementCsv } from '../../domain/documents';
import { kstMonth } from '../../domain/kst';
import { won } from '../../domain/fees';
import AccountCard from '../../components/AccountCard';
import { Link } from 'react-router-dom';
import { isNative, shareTextFile } from '../../data/native';
import { Icon, TabBar, ownerTabs, useData } from '../../components/ui';

export default function Docs() {
  const [month, setMonth] = useState(kstMonth());
  const rows = useData(() => api.wageStatement(session.storeId, month), [month]);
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
    <div className="phone owner">
      <div className="top brown">
        <div style={{ fontWeight: 700, opacity: 0.9 }}>망원 국수집</div>
        <h1 style={{ fontSize: 30 }}>서류함</h1>
      </div>
      <div className="body">
        <div className="card" style={{ border: 'none' }}>
          <b>근로계약서</b>
          <div className="small muted">확정할 때마다 일일 근로계약서가 자동으로 만들어지고, 일하시는 분이 출근 전에 앱에서 동의해요. 근무마다 보관돼요.</div>
        </div>
        <div className="card" style={{ border: 'none' }}>
          <div className="row">
            <b>일용근로소득 지급명세서 자료</b>
          </div>
          <label className="field small">귀속 월
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
          </label>
          {rows?.length === 0 && <div className="small muted">이 달에 완료된 근무가 없어요.</div>}
          {!!rows?.length && (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 15 }}>
                <thead><tr style={{ textAlign: 'left', borderBottom: '2px solid var(--line)' }}><th>성명</th><th>일수</th><th>지급액</th><th>원천세</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.seniorName} style={{ borderBottom: '1px solid var(--line)' }}>
                      <td>{r.seniorName}</td><td>{r.workDays}</td><td>{won(r.totalWage)}</td><td>{won(r.incomeTax + r.localTax)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="small">이달 인건비 합계 <b>{won(total)}</b> · 일당 15만 원 이하는 원천세가 없어요.</div>
          <button className="ghost" type="button" onClick={download} disabled={!rows?.length}>엑셀(CSV)로 내려받기</button>
          <div className="small muted">다음 달 말일까지 홈택스에 내면 돼요. 인건비 비용 처리 근거가 돼요. (세무사 확인 전 참고용)</div>
        </div>
        <div className="section-title"><h2>내 계정</h2></div>
        <Link to="/alarms?r=owner" className="card row" style={{ textDecoration: 'none' }}><b>알림·휴대폰 알림 설정</b><Icon name="chev" /></Link>
        <AccountCard role="owner" />
      </div>
      <TabBar items={ownerTabs} />
    </div>
  );
}
