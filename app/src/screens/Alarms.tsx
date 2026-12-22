import { isToss } from '../platform';
import { useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, session } from '../data';
import { Back } from '../components/ui';
import JobAlert from '../components/JobAlert';
import { PaidChannels, PushCard, ago, useNotifications } from '../components/Notify';
import type { Role } from '../domain/types';

const ICON: Record<string, string> = {
  confirmed: '🎉', auto_confirmed: '🎉', new_applicant: '🙋', unconfirmed: '😢', cancelled: '↩️',
  checked_in: '✅', checked_out: '🏠', late: '⏰', confirm_hours: '📝', completed: '💰', no_show: '⚠️',
  job_changed: '✏️', remind_tomorrow: '📅', remind_soon: '⏰', hire_proposal: '🤝', hire_answer: '🤝', job_closed: '📭',
  new_job: '🌅', report_new: '📮', report_reply: '💬', excused: '🧹', suspension: '⛔',
};

/** 알림함: 최근 알림 + 휴대폰 알림 설정 */
export default function Alarms() {
  const [q] = useSearchParams();
  const role: Role = q.get('r') === 'owner' || (q.get('r') !== 'senior' && session.role === 'owner') ? 'owner' : 'senior';
  const list = useNotifications(role);
  const nav = useNavigate();
  const marked = useRef(false);
  // 처음 열었을 때 안 읽은 표시는 그대로 보여 주고, 서버에는 읽음으로 저장해요
  const firstUnread = useRef<Set<string> | undefined>(undefined);
  if (list && !firstUnread.current) firstUnread.current = new Set(list.filter((n) => !n.readAt).map((n) => n.id));
  useEffect(() => {
    if (!list || marked.current || !list.some((n) => !n.readAt)) return;
    marked.current = true;
    api.markNotificationsRead(role).catch(() => {});
  }, [list, role]);

  const owner = role === 'owner';
  return (
    <div className={`phone${owner ? ' owner' : ''}`}>
      <div className={`top ${owner ? 'dusk' : 'sun'}`}>
        <Back to={owner ? '/o/today' : '/s/jobs'}>{owner ? '오늘' : '일 찾기'}</Back>
        <h1>알림</h1>
      </div>
      <div className="body">
        {list?.length === 0 && (
          <div className="card center" style={{ padding: '28px 18px' }}>
            <div style={{ fontSize: 44 }}>🔔</div>
            <b>아직 알림이 없어요</b>
            <div className="small muted">{owner ? '지원자가 오거나 일손이 출근하면 여기에 알려 드려요.' : '신청한 일이 확정되면 여기에 알려 드려요.'}</div>
          </div>
        )}
        {list?.map((n) => {
          const isNew = firstUnread.current?.has(n.id);
          return (
            <button key={n.id} type="button" className={`card note${isNew ? ' new' : ''}`} onClick={() => n.link && nav(n.link)}>
              <span className="note-ico" aria-hidden="true">{ICON[n.kind] ?? '🔔'}</span>
              <span style={{ flex: 1, textAlign: 'left' }}>
                <span className="row" style={{ alignItems: 'baseline' }}>
                  <b style={{ fontSize: 18.5 }}>{n.title}</b>
                  <span className="small faint" style={{ whiteSpace: 'nowrap' }}>{ago(n.createdAt)}</span>
                </span>
                {n.body && <span className="small muted" style={{ display: 'block', whiteSpace: 'pre-line', marginTop: 2 }}>{n.body}</span>}
              </span>
              {isNew && <span className="note-dot" aria-label="새 알림" />}
            </button>
          );
        })}

        {!owner && <JobAlert />}
        {!isToss && <div className="section-title" style={{ marginTop: 10 }}><h2>알림 받는 방법</h2></div>}
        <PushCard role={role} />
        <PaidChannels />
        <div className="small faint" style={{ padding: '0 4px' }}>알림에는 이름·전화번호 같은 개인정보를 넣지 않아요. 앱 안 알림함은 늘 켜져 있어요.</div>
      </div>
    </div>
  );
}
