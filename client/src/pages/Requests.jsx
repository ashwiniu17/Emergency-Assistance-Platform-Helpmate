import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Plus, ListChecks } from 'lucide-react';
import { api, qs } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useDebounced, useFetch, usePolling } from '../hooks/useFetch';
import { Button, EmptyState, ErrorState, ListSkeleton, PageHeader, Pagination } from '../components/ui';
import { RequestItem } from '../components/request/RequestParts';
import { CATEGORIES, SEVERITIES, STATUS_LABEL } from '../data/constants';

export default function Requests() {
  const { user } = useAuth();
  const [f, setF] = useState({ q: '', status: '', severity: '', category: '', sort: user.role === 'user' ? 'newest' : 'priority', scope: '', page: 1 });
  const q = useDebounced(f.q);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value, page: 1 }));
  const { data, error, loading, reload } = useFetch(
    () => api.get(`/requests${qs({ ...f, q, pageSize: 15 })}`), [q, f.status, f.severity, f.category, f.sort, f.scope, f.page]);
  usePolling(() => reload(true), 15000);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [f.page]);
  const filtered = f.q || f.status || f.severity || f.category;
  const clear = () => setF((s) => ({ ...s, q: '', status: '', severity: '', category: '', page: 1 }));

  return (
    <>
      <PageHeader title={user.role === 'user' ? 'My requests' : 'Requests'} subtitle={user.role === 'user' ? 'Everything you have sent, with full history.' : user.role === 'admin' ? 'All emergency requests on the platform.' : 'Your assignments and unassigned requests.'}
        actions={<Button as={Link} to="/app/sos" variant="danger"><Plus size={18} /> New request</Button>} />
      <div className="card">
        {user.role === 'responder' && (
          <div className="tabs" role="tablist" style={{ padding: '0 1rem' }}>
            {[['', 'All'], ['queue', 'Unassigned queue'], ['mine', 'My cases']].map(([v, l]) => (
              <button key={v} role="tab" className="tab" aria-selected={f.scope === v} onClick={() => setF((s) => ({ ...s, scope: v, page: 1 }))}>{l}</button>))}
          </div>)}
        <div className="toolbar">
          <div className="search"><Search size={16} /><input className="input" type="search" placeholder={user.role === 'user' ? 'Search your requests' : 'Search details or requester name'} aria-label="Search requests" value={f.q} onChange={set('q')} /></div>
          <select className="select" aria-label="Status" value={f.status} onChange={set('status')}>
            <option value="">All statuses</option><option value="active">Active</option><option value="closed">Closed</option>
            {Object.entries(STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <select className="select" aria-label="Severity" value={f.severity} onChange={set('severity')}><option value="">Any severity</option>{SEVERITIES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select>
          <select className="select" aria-label="Category" value={f.category} onChange={set('category')}><option value="">Any category</option>{CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
          <select className="select" aria-label="Sort by" value={f.sort} onChange={set('sort')}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="priority">Highest priority</option></select>
        </div>
        {loading ? <ListSkeleton rows={5} /> : error ? <ErrorState error={error} onRetry={reload} /> :
          data.items.length === 0 ? (filtered
            ? <EmptyState icon={Search} title="No matching requests" action={<Button variant="secondary" size="sm" onClick={clear}>Clear filters</Button>}>Try a different search or remove a filter.</EmptyState>
            : <EmptyState icon={ListChecks} title="No requests yet" action={user.role === 'user' ? <Button as={Link} to="/app/sos" variant="danger">Request help</Button> : null}>{user.role === 'user' ? 'Requests you send will appear here.' : 'New requests will appear here as they come in.'}</EmptyState>
          ) : <ul className="req-list">{data.items.map((r) => <RequestItem key={r.id} r={r} showRequester={user.role !== 'user'} />)}</ul>}
        {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={(p) => setF((s) => ({ ...s, page: p }))} />}
      </div>
    </>
  );
}
