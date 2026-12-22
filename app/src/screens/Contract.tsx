import { useParams, useSearchParams } from 'react-router-dom';
import { kstTime } from '../domain/kst';
import { api } from '../data';
import { isNative } from '../data/native';
import { isToss } from '../platform';
import { ContractView } from '../components/ContractView';
import { Back, Loading, useData } from '../components/ui';

/** 근로계약서 다시 보기 (일하는 분·사장님 공통) */
export default function Contract() {
  const { id = '' } = useParams();
  const owner = useSearchParams()[0].get('r') === 'owner';
  const c = useData(() => api.contract(id), [id]);
  const s = useData(() => api.getApplication(id), [id]);
  if (!c || !s) return <Loading owner={owner} back={owner ? ['/o/docs', '서류함'] : ['/s/shifts', '내 일정']} />;
  const at = s.application.contractAgreedAt;
  return (
    <div className={`phone${owner ? ' owner' : ''}`}>
      <div className={`top ${owner ? 'dusk' : 'white'} no-print`}>
        <Back to={owner ? '/o/docs' : '/s/shifts'}>{owner ? '서류함' : '내 일정'}</Back>
        <h1 style={{ fontSize: 28 }}>근로계약서</h1>
      </div>
      <div className="body">
        <ContractView c={c} />
        <div className="card" role="status" style={{ background: at ? 'var(--leaf-tint)' : 'var(--sun-tint)', border: 'none' }}>
          <b>{at ? '일하는 분이 앱에서 동의했어요' : '아직 일하는 분이 동의하지 않았어요'}</b>
          <div className="small">{at ? kstTime(at, { dateStyle: 'long', timeStyle: 'short' }) : '동의해야 출근할 수 있어요.'}</div>
        </div>
        {!isToss && !isNative() && <button className="ghost no-print" type="button" onClick={() => window.print()}>인쇄하거나 PDF로 저장하기</button>}
      </div>
    </div>
  );
}
