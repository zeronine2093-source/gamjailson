import { Link } from 'react-router-dom';
import { DayScene } from '../components/Brand';
import type { Role } from '../domain/types';

/** 다른 역할의 화면을 열었을 때: 왜 안 되는지와 갈 곳 */
export default function WrongRole({ role }: { role: Role }) {
  const owner = role === 'owner';
  return (
    <div className={`phone${owner ? ' owner' : ''}`}>
      <div className="body empty" style={{ justifyContent: 'center' }}>
        <DayScene small />
        <h1 style={{ fontSize: 24 }}>{owner ? '일하는 분께만 보이는 화면이에요' : '사장님께만 보이는 화면이에요'}</h1>
        <div className="muted">{owner ? '지금 계정은 사장님으로 가입돼 있어요.' : '지금 계정은 일하는 분으로 가입돼 있어요.'} 한 계정은 한 가지로만 쓸 수 있어요. 바꾸고 싶으면 고객센터에 알려 주세요.</div>
        <Link className={`big${owner ? ' dusk' : ''}`} to={owner ? '/o/today' : '/s/jobs'}>{owner ? '오늘 근무 보기' : '일자리 보기'}</Link>
        <Link className="ghost" to={`/report?t=none&k=inquiry&r=${role}`}>고객센터에 물어보기</Link>
      </div>
    </div>
  );
}
