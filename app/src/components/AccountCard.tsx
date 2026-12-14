import { Link, useNavigate } from 'react-router-dom';
import { live, session } from '../data';
import { signOut } from '../data/supabase';
import { Icon } from './ui';

/** 내 정보·서류함 아래: 고객센터, 약관·개인정보처리방침·로그아웃·회원 탈퇴 */
export default function AccountCard({ role = 'senior' }: { role?: 'senior' | 'owner' }) {
  const nav = useNavigate();
  const rows: [string, string][] = [
    [`/help?r=${role}`, '고객센터 · 신고·문의'],
    ['/legal/terms', '이용약관'],
    ['/legal/privacy', '개인정보처리방침'],
    ['/legal/location', '위치기반서비스 이용약관'],
  ];
  return (
    <div className="card" style={{ padding: '6px 4px' }}>
      {rows.map(([to, l]) => (
        <Link key={to} to={to} className="row" style={{ minHeight: 50, padding: '0 14px', textDecoration: 'none' }}>
          <span style={{ fontWeight: 700 }}>{l}</span>
          <Icon name="chev" />
        </Link>
      ))}
      {live && !session.preview && (
        <button type="button" className="row" style={{ minHeight: 50, padding: '0 14px', background: 'none', border: 'none', font: 'inherit', cursor: 'pointer', textAlign: 'left' }} onClick={() => signOut().then(() => nav('/', { replace: true }))}>
          <span style={{ fontWeight: 700 }}>로그아웃</span>
        </button>
      )}
      <Link to="/withdraw" className="row" style={{ minHeight: 50, padding: '0 14px', textDecoration: 'none', color: 'var(--soft)' }}>
        <span>회원 탈퇴</span>
        <Icon name="chev" />
      </Link>
    </div>
  );
}
