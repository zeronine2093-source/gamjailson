import { isToss } from '../../platform';
import { Link } from 'react-router-dom';
import { api, live, session } from '../../data';
import { kstMonth } from '../../domain/kst';
import { resetMock } from '../../data/mockApi';
import { won } from '../../domain/fees';
import AccountCard from '../../components/AccountCard';
import { Icon, TabBar, TaskIcon, seniorTabs, useData, useOnce } from '../../components/ui';
import { CoupangBanner } from '../../components/CoupangBanner';
import { myIdentity } from '../../data/identity';

export default function Me() {
  const month = kstMonth();
  const earn = useData(() => api.myEarnings(session.seniorId, month), []);
  const rec = useData(() => api.myRecord(session.seniorId), []);
  const pen = useData(() => api.myPenalty(session.seniorId), []);
  const hires = useData(() => api.myHireProposals(session.seniorId), []);
  const profile = useData(() => api.myProfile(session.seniorId), []);
  const [busy, once] = useOnce();
  const idv = useData(() => myIdentity().catch(() => null), []);
  const until = (iso: string) => new Date(iso).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' });

  const stats: [string, string][] = [
    ['일한 횟수', rec ? `${rec.worked}번` : '…'],
    ['출근율', rec?.attendancePercent !== undefined ? `${rec.attendancePercent}%` : '-'],
    ['좋았어요', rec?.rating.goodPercent !== undefined ? `${rec.rating.goodPercent}%` : '-'],
    ['결근', rec ? `${rec.noShow}번` : '…'],
  ];

  return (
    <div className="phone">
      <div className="top sun" style={{ paddingBottom: 22 }}>
        <div className="row">
          <h1>{profile?.name ? `${profile.name} 님` : '내 정보'}</h1>
          <span className="pill" style={{ background: 'rgba(255,255,255,.7)', padding: '6px 12px' }}><Icon name="shield" size={14} />기록은 내 것</span>
        </div>
        <div className="card" style={{ marginTop: 8, gap: 12 }}>
          <div className="row">
            <b>내 일 기록</b>
          </div>
          <div className="grid2" style={{ gridTemplateColumns: 'repeat(4, minmax(0,1fr))', gap: 4 }}>
            {stats.map(([l, v]) => (
              <div key={l} style={{ textAlign: 'center' }}>
                <div style={{ fontWeight: 800, fontSize: 20 }}>{v}</div>
                <div className="small muted" style={{ fontSize: 15 }}>{l}</div>
              </div>
            ))}
          </div>
          <div className="small muted">사장님들은 이 기록을 보고 확정해요. 누가 어떤 평가를 남겼는지는 보이지 않아요.</div>
        </div>
      </div>

      <div className="body">
        {hires?.filter((h) => h.status !== 'declined').map((h) => (
          <div key={h.id} className="card on">
            <b>{h.status === 'accepted' ? `${h.storeName}에 좋다고 답했어요` : `${h.storeName}에서 정식으로 함께 일하자고 해요`}</b>
            <div className="small">{h.status === 'accepted' ? '사장님이 전화로 일하는 날과 급여를 정하러 연락할 거예요.' : '좋다고 답하면 사장님이 전화로 일하는 날과 급여를 의논해요. 답한다고 바로 채용되는 것은 아니에요.'}</div>
            {h.status === 'proposed' && (
              <div className="grid2">
                <button className="ghost" type="button" disabled={busy} onClick={() => once(() => api.respondHire(h.id, false))}>이번엔 어려워요</button>
                <button className="ghost" type="button" disabled={busy} style={{ borderColor: 'var(--main)', color: 'var(--main)' }} onClick={() => once(() => api.respondHire(h.id, true))}>좋아요</button>
              </div>
            )}
          </div>
        ))}
        {pen && (pen.blockedUntil || pen.suspendedUntil || pen.strikes > 0 || pen.lateCancels > 0) && (
          <div className="card" style={{ background: 'var(--sun-tint)', border: 'none' }}>
            <b>{pen.suspendedUntil ? `운영자가 ${until(pen.suspendedUntil)}까지 이용을 멈췄어요` : pen.blockedUntil ? `${until(pen.blockedUntil)}까지 신청할 수 없어요` : '최근 30일에 노쇼·늦은 취소가 있어요'}</b>
            <div className="small">노쇼 {pen.noShows}번 · 늦은 취소 {pen.lateCancels}번 (30일 안에 노쇼 2번이면 7일 동안 신청을 못 해요. 늦은 취소 3번은 노쇼 1번)</div>
            <Link to="/help?r=senior" className="small" style={{ color: 'var(--main)', fontWeight: 700 }}>사정이 있었다면 고객센터에 알려 주세요</Link>
          </div>
        )}
        <div className="card">
          <div className="row"><b>이번 달 번 돈</b><span className="small muted">{earn?.count ?? 0}번 일함</span></div>
          <div style={{ fontWeight: 800, fontSize: 32, color: 'var(--leaf)', letterSpacing: '-.02em' }}>{earn ? won(earn.total) : '…'}</div>
        </div>

        {!isToss && <div className="grid3">
          <Link to="/verify?next=/s/me" className="stat" style={{ gap: 6, padding: '14px 8px', color: 'inherit', textDecoration: 'none' }}>
            <span style={{ color: idv ? 'var(--leaf)' : 'var(--faint)' }}><Icon name="shield" size={26} /></span>
            <b style={{ fontSize: 15 }}>본인인증</b>
            <span style={{ color: idv ? 'var(--leaf)' : 'var(--soft)' }}>{idv ? (idv.test ? '시험 완료' : '완료') : '하러 가기'}</span>
          </Link>
          {([['계좌 등록', 'won'], ['보건증', 'star']] as const).map(([l, ic]) => (
            <div key={l} className="stat" style={{ gap: 6, padding: '14px 8px' }}>
              <span style={{ color: 'var(--faint)' }}><Icon name={ic} size={26} /></span>
              <b style={{ fontSize: 15 }}>{l}</b>
              <span style={{ color: 'var(--soft)' }}>준비 중</span>
            </div>
          ))}
        </div>}

        {rec && rec.byTask.length > 0 && (
          <div className="card">
            <b>업무별로 잘한 일</b>
            {rec.byTask.map((t) => (
              <div key={t.task} className="row" style={{ gap: 10 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}><TaskIcon task={t.task} size={34} />{t.task}</span>
                <span className="pill lgreen">{t.rating.goodPercent !== undefined ? `좋았어요 ${t.rating.goodPercent}%` : '평가 모으는 중'}</span>
              </div>
            ))}
          </div>
        )}

        <div className="card" style={{ padding: '6px 4px' }}>
          {([['/my-info', '내 정보 고치기', 'people'], ['/alarms?r=senior', '알림·휴대폰 알림 설정', 'bolt'], ['/s/shifts', '지난 일·근로계약서', 'clock'], ['/s/jobs', '일자리 둘러보기', 'pin']] as const).map(([to, l, ic]) => (
            <Link key={l} to={to} className="row" style={{ minHeight: 54, padding: '0 14px', textDecoration: 'none' }}>
              <span style={{ display: 'flex', gap: 12, alignItems: 'center', fontWeight: 700 }}><Icon name={ic} size={20} />{l}</span>
              <Icon name="chev" />
            </Link>
          ))}
        </div>

        <CoupangBanner where="me" />
        <AccountCard />
        {!isToss && !(live && !session.preview) && (
          <>
            <Link to="/o/jobs" className="small center" style={{ color: 'var(--owner)', fontWeight: 700 }}>사장님 화면으로 바꿔 보기 (시험용)</Link>
            <button className="link" type="button" onClick={() => { resetMock(); location.reload(); }}>예시 데이터 처음으로 되돌리기 (시험용)</button>
          </>
        )}
      </div>
      <TabBar items={seniorTabs} />
    </div>
  );
}
