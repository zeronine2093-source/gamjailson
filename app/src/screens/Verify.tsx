import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/ui';

/**
 * 가입 다음 단계: 휴대폰 본인인증(PASS 등).
 * 실제 인증은 사업자등록 뒤 본인확인기관과 계약해야 쓸 수 있어서, 지금은 화면만 있고 "나중에 하기"로 넘어가요.
 * TODO(verify): 포트원 등으로 휴대폰 본인인증 연결 → 이름·생년월일·CI를 서버에 저장, 근로계약서에 사용.
 */
export default function Verify() {
  const nav = useNavigate();
  const [q] = useSearchParams();
  const next = q.get('next') || '/s/jobs';
  const [tried, setTried] = useState(false);
  const owner = next.startsWith('/o');
  const go = () => nav(next, { replace: true });

  return (
    <div className={`phone${owner ? ' owner' : ''}`} style={{ background: 'var(--paper)' }}>
      <div style={{ height: 4, background: owner ? 'var(--owner)' : 'var(--leaf)' }} />
      <div className="body" style={{ gap: 18, paddingTop: 36 }}>
        <span className="icon-tile lg" style={{ background: owner ? 'var(--owner-tint)' : 'var(--leaf-tint)', color: owner ? 'var(--owner)' : 'var(--leaf)' }}>
          <Icon name="shield" size={38} />
        </span>
        <h1 style={{ fontSize: 26 }}>가입 완료!<br />본인인증을 한 번만 해 주세요</h1>
        <div className="muted">근로계약서를 만들고, 다른 사람이 내 이름으로 가입하지 못하게 막는 데 써요.</div>
        <div className="card" style={{ gap: 10 }}>
          {['휴대폰으로 1분이면 끝나요', '인증한 정보는 근로계약서에만 쓰여요', owner ? '인증한 사장님 공고에는 "본인인증" 표시가 붙어요' : '인증하면 사장님이 더 믿고 확정해요'].map((t) => (
            <div key={t} style={{ display: 'flex', gap: 10, alignItems: 'center' }}><span style={{ color: 'var(--leaf)' }}><Icon name="shield" size={18} /></span>{t}</div>
          ))}
        </div>
        {tried && (
          <div className="card" style={{ background: 'var(--yolk-tint)', borderColor: '#f3e3a8', boxShadow: 'none' }}>
            <b>본인인증은 정식 오픈 때 열려요</b>
            <div className="small muted">지금은 시범 운영 중이라 바로 시작하셔도 돼요. 열리면 알려 드릴게요.</div>
          </div>
        )}
      </div>
      <div className="foot">
        {!tried ? (
          <button className={`big${owner ? ' brown' : ''}`} type="button" onClick={() => setTried(true)}>휴대폰 본인인증 하기</button>
        ) : (
          <button className={`big${owner ? ' brown' : ''}`} type="button" onClick={go}>시작하기</button>
        )}
        {!tried && <button className="link" type="button" onClick={go}>나중에 하기</button>}
      </div>
    </div>
  );
}
