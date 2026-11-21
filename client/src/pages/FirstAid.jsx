import { useMemo, useState } from 'react';
import { ChevronDown, Search, Siren } from 'lucide-react';
import { PageHeader, EmptyState, Badge } from '../components/ui';
import { FIRST_AID, FIRST_AID_CATEGORIES, FIRST_AID_DISCLAIMER } from '../data/firstAid';

export default function FirstAid() {
  const [q, setQ] = useState(''); const [cat, setCat] = useState('All'); const [open, setOpen] = useState(null);
  const list = useMemo(() => FIRST_AID.filter((g) => (cat === 'All' || g.category === cat) && g.title.toLowerCase().includes(q.trim().toLowerCase())), [q, cat]);
  return (
    <>
      <PageHeader title="First aid guides" subtitle={`${FIRST_AID.length} quick guides for common emergencies.`} />
      <div className="banner warn" style={{ marginBottom: '1rem' }}><Siren size={18} /><span>{FIRST_AID_DISCLAIMER}</span></div>
      <div className="toolbar" style={{ padding: 0, border: 0, marginBottom: '.8rem' }}>
        <div className="search"><Search size={16} /><input className="input" type="search" aria-label="Search first aid guides" placeholder="Search e.g. burns, choking, CPR" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>
      <div className="row wrap" style={{ gap: '.5rem', marginBottom: '1rem' }} role="group" aria-label="Filter by category">
        {['All', ...FIRST_AID_CATEGORIES].map((c) => <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>)}
      </div>
      {list.length === 0 ? <div className="card"><EmptyState icon={Search} title="No guides found">Try another keyword or category.</EmptyState></div> : list.map((g) => (
        <div className="accordion" key={g.id}>
          <button aria-expanded={open === g.id} aria-controls={`fa-${g.id}`} onClick={() => setOpen(open === g.id ? null : g.id)}>
            <span style={{ flex: 1 }}>{g.title}</span>
            {g.urgent && <Badge tone="critical" plain>Call emergency services</Badge>}
            <ChevronDown size={18} style={{ transform: open === g.id ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />
          </button>
          {open === g.id && <div className="panel" id={`fa-${g.id}`}><ol>{g.steps.map((s, i) => <li key={i}>{s}</li>)}</ol></div>}
        </div>))}
    </>
  );
}
