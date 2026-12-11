import type { DailyContract } from '../domain/documents';

export function ContractView({ c }: { c: DailyContract }) {
  return (
    <div className="card" style={{ border: '2px solid var(--line)', textAlign: 'left' }}>
      <h2 style={{ fontSize: 22 }}>{c.title}</h2>
      <dl className="kv small" style={{ display: 'grid', gridTemplateColumns: '84px minmax(0,1fr)', margin: 0 }}>
        {c.rows.map(([k, v]) => (
          <div key={k} style={{ display: 'contents' }}>
            <dt className="muted" style={{ fontWeight: 700 }}>{k}</dt>
            <dd style={{ margin: 0 }}>{v}</dd>
          </div>
        ))}
      </dl>
      <ul className="small muted" style={{ margin: 0, paddingLeft: '1.1em' }}>
        {c.clauses.map((x) => <li key={x}>{x}</li>)}
      </ul>
    </div>
  );
}
