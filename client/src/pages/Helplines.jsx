import { useMemo, useState } from 'react';
import { PhoneCall, Search } from 'lucide-react';
import { PageHeader, EmptyState } from '../components/ui';
import { HELPLINES } from '../data/helplines';
import { telHref } from '../utils/format';

export default function Helplines() {
  const [q, setQ] = useState(''); const [cat, setCat] = useState('All');
  const cats = ['All', ...new Set(HELPLINES.map((h) => h.category))];
  const list = useMemo(() => HELPLINES.filter((h) => (cat === 'All' || h.category === cat) && `${h.name} ${h.desc} ${h.number}`.toLowerCase().includes(q.toLowerCase())), [q, cat]);
  return (
    <>
      <PageHeader title="Emergency helplines" subtitle="Tap a number to call from your phone. Numbers shown are for India." />
      <div className="banner danger" style={{ marginBottom: '1rem' }}><PhoneCall size={18} /><span><strong>112</strong> is India’s single emergency number for police, fire and ambulance. Use it first in any life-threatening situation.</span></div>
      <div className="toolbar" style={{ padding: 0, border: 0, marginBottom: '.8rem' }}>
        <div className="search"><Search size={16} /><input className="input" type="search" aria-label="Search helplines" placeholder="Search helplines" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>
      <div className="row wrap" style={{ gap: '.5rem', marginBottom: '1rem' }} role="group" aria-label="Filter by category">
        {cats.map((c) => <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>)}
      </div>
      {list.length === 0 ? <div className="card"><EmptyState icon={Search} title="No helplines match">Try a different search term.</EmptyState></div> : (
        <div className="grid cols-3">
          {list.map((h) => (
            <a key={h.name} className="card card-pad quick" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '.4rem', fontWeight: 400 }} href={telHref(h.number)}>
              <span className="badge plain b-neutral">{h.category}</span>
              <strong style={{ fontSize: '1rem' }}>{h.name}</strong>
              <span className="muted small">{h.desc}</span>
              <span className="row" style={{ marginTop: 'auto', color: 'var(--red-700)', fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '1.4rem' }}><PhoneCall size={18} /> {h.number}</span>
            </a>))}
        </div>)}
      <p className="small muted" style={{ marginTop: '1rem' }}>Helpline numbers can change. Please verify important numbers with official sources for your state.</p>
    </>
  );
}
