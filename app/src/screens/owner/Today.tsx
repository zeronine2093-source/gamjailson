import { isToss } from '../../platform';
import { Link } from 'react-router-dom';
import { api, session } from '../../data';
import { today } from '../../data/seed';
import { addDays } from '../../domain/series';
import { Icon, TabBar, clock, dayLabel, ownerTabs, useData } from '../../components/ui';
import { Bell, PushCard } from '../../components/Notify';

export default function Today() {
  const list = useData(() => api.todayShifts(session.storeId, today()), []);
  // 지난 3일 근무 가운데 아직 마무리하지 않은 것 (퇴근 확인을 해야 기록과 서류에 들어가요)
  const late = useData(() => Promise.all([1, 2, 3].map((n) => api.todayShifts(session.storeId, addDays(today(), -n)))).then((x) => x.flat().filter((v) => ['confirmed', 'checked_in', 'checked_out'].includes(v.application.status))), []);
  const jobs = useData(() => api.ownerJobs(session.storeId), []);
  const store = useData(() => api.storeInfo(session.storeId), []);
  const prog = useData(() => api.ownerProgress(session.storeId), []);
  const hires = useData(() => api.hireProposals(session.storeId), []);
  const yes = hires?.filter((h) => h.status === 'accepted' && h.applicationId && Date.now() - new Date(h.createdAt).getTime() < 30 * 86_400_000);
  const jobOf = (id: string) => jobs?.find((j) => j.id === id);
  const missions: [string, string, boolean, string?][] = [
    ['가게 정보 등록', '가입할 때 끝났어요', true],
    ['사업자 확인', store?.bizStatus === 'verified' ? '확인 완료' : store?.bizStatus === 'rejected' ? '번호를 다시 확인해 주세요' : '하루일손이 확인 중이에요 (보통 1일)', store?.bizStatus === 'verified', store?.bizStatus === 'rejected' ? '/o/store' : undefined],
    ['첫 공고 올리기', '3분이면 돼요', (prog?.jobs ?? 0) > 0, '/o/post'],
    ['첫 일손 확정하기', '지원자 중에 골라 확정해요', (prog?.confirmed ?? 0) > 0, '/o/jobs'],
    ['출근 QR 붙이기', '인쇄해서 가게에 붙여요', localStorage.getItem('gamjailson-qr-printed') === '1', '/o/qr'],
  ];
  const doneCount = missions.filter((m) => m[2]).length;
  const showMissions = !!prog && !!store && (prog.confirmed === 0 || store.bizStatus !== 'verified');
  return (
    <div className="phone owner">
      <div className="top dusk" style={{ gap: 14 }}>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div>
          <div style={{ fontWeight: 500, color: '#d9d8f2' }}>{store?.name ? `${store.name} 사장님` : ''}</div>
          <h1>{!list ? '오늘 일손을 확인하고 있어요' : list.length ? `오늘 일손 ${list.length}명이에요` : '오늘 확정된 일손이 없어요'}</h1>
          </div>
          <Bell role="owner" light />
        </div>
        <Link to="/o/post" className="big sun"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>일손 구하기</Link>
      </div>
      <div className="body">
        {/* 오늘 오시는 분이 가장 급한 일이라 맨 위에 둬요 */}
        {!!list?.length && <div className="section-title"><h2>오늘 근무</h2></div>}
        {list?.map(({ application: a, senior }) => {
          const j = jobOf(a.jobId);
          const status = { confirmed: ['출근 전', 'orange'], checked_in: ['일하는 중', 'green'], checked_out: ['퇴근함 · 확인 필요', 'green'], completed: ['확인 완료', 'lgreen'], no_show: ['안 오심', 'orange'] }[a.status as string] ?? ['', ''];
          return (
            <div key={a.id} className={`card${a.status === 'checked_in' || a.status === 'checked_out' ? ' on' : ''}`}>
              <div className="row"><h2 style={{ fontSize: 22 }}>{senior.name} 님{j ? ` · ${j.task}` : ''}</h2><span className={`pill ${status[1]}`}>{status[0]}</span></div>
              <div>
                {/* 공고가 아직 안 왔으면 시각을 비워 둬요 */}
                {[a.checkInAt ? `${clock(a.checkInAt)} 출근${a.checkInMethod === 'qr' ? ' (QR)' : ''}` : j && `${j.start} 시작`, a.checkOutAt ? `${clock(a.checkOutAt)} 퇴근` : j && `${j.end} 퇴근 예정`].filter(Boolean).join(' · ')}
              </div>
              <div className="grid2">
                {senior.phone && <a className="ghost" href={`tel:${senior.phone}`}>전화하기</a>}
                {a.status !== 'completed' && a.status !== 'no_show' && (
                  <Link className="ghost" to={`/o/review/${a.id}`} style={a.status === 'confirmed' ? undefined : { background: 'var(--owner)', color: '#fff', borderColor: 'var(--owner)' }}>
                    {a.status === 'confirmed' ? '안 오셨어요' : a.status === 'checked_in' ? '근무 마무리' : '퇴근 확인'}
                  </Link>
                )}
                {a.status === 'completed' && <Link className="ghost" to={`/o/review/${a.id}`}>다시 보기</Link>}
              </div>
            </div>
          );
        })}
        {(prog?.jobs ?? 0) > 0 && <PushCard role="owner" compact />}
        {yes?.map((h) => (
          <Link key={h.id} to={`/o/review/${h.applicationId}`} className="card on row" style={{ flexDirection: 'row', textDecoration: 'none' }}>
            <span><b>정식 채용 제안에 좋다고 하신 분이 있어요</b><span className="small muted" style={{ display: 'block' }}>전화로 일하는 날과 급여를 정해 주세요</span></span><Icon name="chev" />
          </Link>
        ))}
        {!!late?.length && (
          <div className="card" style={{ background: 'var(--sun-tint)', border: 'none' }}>
            <b>지난 근무 {late.length}건을 마무리해 주세요</b>
            <div className="small">확인을 마쳐야 일하신 분 기록과 지급 서류에 들어가요.</div>
            {late.map(({ application: a, senior }) => (
              <Link key={a.id} to={`/o/review/${a.id}`} className="row tap" style={{ borderTop: '1px solid var(--line)', paddingTop: 8, textDecoration: 'none', color: 'inherit' }}>
                <span><b>{senior.name} 님{jobOf(a.jobId) ? ` · ${jobOf(a.jobId)!.task}` : ''}</b><span className="small muted" style={{ display: 'block' }}>{jobOf(a.jobId) ? `${dayLabel(jobOf(a.jobId)!.date)} · ` : ''}{a.status === 'checked_out' ? '퇴근했어요' : a.status === 'checked_in' ? '퇴근을 안 눌렀어요' : '출근 기록이 없어요'}</span></span><Icon name="chev" />
              </Link>
            ))}
          </div>
        )}
        {store && store.lat == null && (
          <Link to="/o/store" className="card on row" style={{ flexDirection: 'row', textDecoration: 'none' }}>
            <span><b>가게 위치를 저장해 주세요</b><span className="small muted" style={{ display: 'block' }}>가게에 계실 때 한 번만 누르면 돼요. 그전에는 QR로만 출근할 수 있어요</span></span><Icon name="chev" />
          </Link>
        )}
        {showMissions && (
          <div className="card" style={{ gap: 4 }}>
            <div className="row"><h2 style={{ fontSize: 20 }}>시작 미션</h2><span className="pill orange">{doneCount}/{missions.length}</span></div>
            <div className="small muted" style={{ marginBottom: 4 }}>하나씩 끝내면 바로 일손을 구할 수 있어요.</div>
            {missions.map(([t, sub, done, to], i) => {
              const inner = (<><span className="dot">{done ? '✓' : i + 1}</span><span style={{ flex: 1 }}><b className="mt">{t}</b><span className="small muted" style={{ display: 'block' }}>{sub}</span></span>{!done && to && <span style={{ color: 'var(--owner)' }}><Icon name="chev" size={20} /></span>}</>);
              return !done && to ? <Link key={t} to={to} className="mission">{inner}</Link> : <div key={t} className={`mission${done ? ' done' : ''}`}>{inner}</div>;
            })}
          </div>
        )}
        <Link to="/o/jobs" className="owner-cta">지난 공고 그대로 다시 올리기<Icon name="chev" size={22} /></Link>
        <div className="card">
          <h2 style={{ fontSize: 20 }}>가게 출근용 QR</h2>
          <div className="small muted">인쇄해서 주방 입구에 붙여 두세요. 위치가 안 잡힐 때 일하시는 분이 {isToss ? '하루일손에서' : '휴대폰 카메라로'} 찍으면 출근돼요. 최저임금 안내도 같이 들어가요.</div>
          <Link className="ghost" to="/o/qr" style={{ borderColor: 'var(--owner)', color: 'var(--owner)' }}>출근 QR 인쇄하기</Link>
        </div>
      </div>
      <TabBar items={ownerTabs} />
    </div>
  );
}
