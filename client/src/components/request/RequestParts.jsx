import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { categoryOf, STATUS_LABEL, STATUS_ORDER } from '../../data/constants';
import { SeverityBadge, StatusBadge } from '../ui';
import { timeAgo } from '../../utils/format';

export const SEVERITY_COLOR = { low: '#175cd3', medium: '#f79009', high: '#ef6820', critical: '#d92d20' };

export function RequestItem({ r, showRequester }) {
  const cat = categoryOf(r.category); const Icon = cat.icon;
  return (
    <li>
      <Link to={`/app/requests/${r.id}`} className="req-item">
        <span className={`sev-bar ${r.severity}`} aria-hidden="true" />
        <Icon size={22} color="var(--ink-3)" aria-hidden="true" style={{ flex: 'none' }} />
        <div className="main">
          <div className="title">{cat.label}{showRequester && <span className="muted" style={{ fontWeight: 500, textTransform: 'none' }}> · {r.requester.name}</span>}</div>
          <div className="desc">{r.description || 'No additional details'}</div>
        </div>
        <div className="meta">
          <div className="row" style={{ gap: '.4rem' }}><SeverityBadge value={r.severity} /><StatusBadge value={r.status} /></div>
          <span className="small muted">{timeAgo(r.createdAt)}{r.assignedResponder ? ` · ${r.assignedResponder.name}` : ''}</span>
        </div>
      </Link>
    </li>
  );
}

/** Visual progress for the normal path. Cancelled requests show as a single notice instead. */
export function StatusTracker({ status }) {
  if (status === 'cancelled') return <div className="banner" style={{ background: 'var(--slate-100)', borderColor: 'var(--line)' }}>This request was cancelled.</div>;
  const idx = STATUS_ORDER.indexOf(status);
  return (
    <ol className="tracker" style={{ listStyle: 'none', padding: 0, margin: 0 }} aria-label={`Status: ${STATUS_LABEL[status]}`}>
      {STATUS_ORDER.map((s, i) => (
        <li key={s} className={`st ${i < idx || status === 'resolved' ? 'done' : i === idx ? 'now' : ''}`} aria-current={i === idx ? 'step' : undefined}>
          <span className="dot">{(i < idx || status === 'resolved') && <Check size={15} strokeWidth={3} />}</span>
          {STATUS_LABEL[s].replace('Responder assigned', 'Assigned')}
        </li>
      ))}
    </ol>
  );
}
