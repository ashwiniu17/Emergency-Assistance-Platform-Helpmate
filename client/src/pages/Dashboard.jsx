import { lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, BookHeart, MapPin, Phone, Users, ArrowRight, Radio } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, qs } from '../api/client';
import { useFetch, usePolling } from '../hooks/useFetch';
import { Button, EmptyState, ErrorState, ListSkeleton, PageHeader, Skeleton, StatusBadge, SeverityBadge } from '../components/ui';
import { RequestItem, StatusTracker, SEVERITY_COLOR } from '../components/request/RequestParts';
import LazyMap from '../components/map/LazyMap';
import { categoryOf } from '../data/constants';
import { timeAgo } from '../utils/format';

const Charts = lazy(() => import('../components/admin/Charts').then((m) => ({ default: m.TrendChart })));
const Distribution = lazy(() => import('../components/admin/Charts').then((m) => ({ default: m.Distribution })));

export default function Dashboard() {
  const { user } = useAuth();
  return user.role === 'user' ? <MemberDashboard user={user} /> : <StaffDashboard user={user} />;
}

function MemberDashboard({ user }) {
  const active = useFetch(() => api.get('/requests/active'), []);
  const recent = useFetch(() => api.get(`/requests${qs({ pageSize: 5 })}`), []);
  const contacts = useFetch(() => api.get('/contacts'), []);
  usePolling(() => { active.reload(true); recent.reload(true); }, 8000);
  const req = active.data?.request;
  const cat = req && categoryOf(req.category);

  return (
    <>
      <PageHeader title={`Hello, ${user.fullName.split(' ')[0]}`} subtitle="Stay prepared. Help is organised here, but 112 is always the first call in danger." />
      {active.loading ? <Skeleton h={190} style={{ borderRadius: 24 }} /> : active.error ? <ErrorState error={active.error} onRetry={active.reload} /> : req ? (
        <div className="card">
          <div className={`sev-banner ${req.severity}`} />
          <div className="card-body stack">
            <div className="row between wrap">
              <div className="row"><span className="dot-live" /><h2 style={{ margin: 0 }}>Your active request</h2></div>
              <div className="row"><SeverityBadge value={req.severity} /><StatusBadge value={req.status} /></div>
            </div>
            <p style={{ margin: 0 }}><strong>{cat.label}</strong> · started {timeAgo(req.createdAt)}{req.assignedResponder && <> · Responder: <strong>{req.assignedResponder.name}</strong></>}</p>
            <StatusTracker status={req.status} />
            <div className="row wrap"><Button as={Link} to={`/app/requests/${req.id}`}>Open live view <ArrowRight size={16} /></Button><a className="btn btn-secondary" href="tel:112">Call 112</a></div>
          </div>
        </div>
      ) : (
        <div className="sos-card">
          <div style={{ position: 'relative', zIndex: 1 }}>
            <h2>Need help right now?</h2>
            <p>Send a request in two taps. Responders see it immediately and your contacts can be alerted.</p>
            <p className="small" style={{ marginTop: '.6rem', color: '#94a3b8' }}>Life in danger? Call 112 first.</p>
          </div>
          <Link to="/app/sos" className="sos-btn" aria-label="Start an emergency request"><span>GET<br />HELP<small>request</small></span></Link>
        </div>
      )}

      {!contacts.loading && !contacts.error && contacts.data.items.length === 0 && (
        <div className="banner warn" style={{ marginTop: '1rem' }}><AlertTriangle size={18} />
          <span>You have no emergency contacts yet, so nobody can be alerted when you send a request. <Link to="/app/contacts"><strong>Add a contact</strong></Link>.</span></div>
      )}
      {!contacts.loading && contacts.data?.items.length > 0 && !contacts.data.items.some((c) => c.email) && (
        <div className="banner warn" style={{ marginTop: '1rem' }}><AlertTriangle size={18} />
          <span>None of your contacts has an email address, and alerts are sent by email. <Link to="/app/contacts"><strong>Add an email</strong></Link>.</span></div>
      )}

      <div className="grid cols-4 quick-grid" style={{ margin: '1.25rem 0' }}>
        <a className="quick" href="tel:112"><span className="ico"><Phone size={20} /></span>Call 112</a>
        <Link className="quick" to="/app/nearby"><span className="ico"><MapPin size={20} /></span>Nearby help</Link>
        <Link className="quick" to="/app/first-aid"><span className="ico"><BookHeart size={20} /></span>First aid</Link>
        <Link className="quick" to="/app/contacts"><span className="ico"><Users size={20} /></span>My contacts</Link>
      </div>

      <div className="card">
        <div className="card-head"><h2>Recent requests</h2><Button as={Link} to="/app/requests" variant="ghost" size="sm">View all</Button></div>
        {recent.loading ? <ListSkeleton rows={3} /> : recent.error ? <ErrorState error={recent.error} onRetry={recent.reload} /> :
          recent.data.items.length === 0 ? <EmptyState title="No requests yet">When you send an emergency request it will appear here with its full history.</EmptyState> :
            <ul className="req-list">{recent.data.items.map((r) => <RequestItem key={r.id} r={r} />)}</ul>}
      </div>
    </>
  );
}

const Stat = ({ label, value, hint, tone }) => (
  <div className="card stat"><div className="label">{label}</div><div className="value" style={tone ? { color: tone } : undefined}>{value}</div>{hint && <div className="hint">{hint}</div>}</div>
);

function StaffDashboard({ user }) {
  const isAdmin = user.role === 'admin';
  const stats = useFetch(() => (isAdmin ? api.get('/admin/stats') : Promise.resolve(null)), [isAdmin]);
  const queue = useFetch(() => api.get(`/requests${qs({ status: 'active', sort: 'priority', pageSize: 50 })}`), []);
  usePolling(() => { queue.reload(true); if (isAdmin) stats.reload(true); }, 10000);

  const items = queue.data?.items || [];
  const mine = items.filter((r) => r.assignedResponder?.id === user.id);
  const waiting = items.filter((r) => !r.assignedResponder);
  const critical = items.filter((r) => r.severity === 'critical').length;
  const markers = items.filter((r) => r.location).map((r) => ({
    id: r.id, title: `${categoryOf(r.category).label} request, ${r.severity}`, lat: r.location.latitude, lng: r.location.longitude, color: SEVERITY_COLOR[r.severity], label: r.severity[0].toUpperCase(),
    popup: <div><strong>{categoryOf(r.category).label}</strong> · {r.severity}<br />{r.requester.name}<br /><Link to={`/app/requests/${r.id}`}>Open request</Link></div>,
  }));
  const s = stats.data;

  return (
    <>
      <PageHeader title={isAdmin ? 'Operations overview' : 'Responder dashboard'} subtitle={isAdmin ? 'Live view of emergency requests and your response team.' : 'Take unassigned requests and manage your active cases.'}
        actions={<span className="row small muted"><Radio size={16} /> Live · refreshes every 10 s</span>} />
      <div className="grid cols-4">
        {isAdmin ? (<>
          <Stat label="Active requests" value={s ? s.totals.active : '–'} />
          <Stat label="Awaiting response" value={s ? s.totals.unassigned : '–'} tone={s?.totals.unassigned ? 'var(--amber-600)' : undefined} hint="Not yet acknowledged" />
          <Stat label="Resolved" value={s ? s.totals.resolved : '–'} />
          <Stat label="Avg. time to acknowledge" value={s ? (s.averageMinutesToAcknowledge ?? '–') : '–'} hint={s?.averageMinutesToAcknowledge != null ? 'minutes' : 'No data yet'} />
        </>) : (<>
          <Stat label="Waiting for a responder" value={queue.loading ? '–' : waiting.length} tone={waiting.length ? 'var(--amber-600)' : undefined} />
          <Stat label="My active cases" value={queue.loading ? '–' : mine.length} />
          <Stat label="Critical in view" value={queue.loading ? '–' : critical} tone={critical ? 'var(--red-600)' : undefined} />
          <Stat label="Total active" value={queue.loading ? '–' : items.length} />
        </>)}
      </div>

      <div className="detail-grid" style={{ marginTop: '1.25rem' }}>
        <div className="stack">
          <div className="card">
            <div className="card-head"><h2>{isAdmin ? 'Priority queue' : 'Requests needing attention'}</h2><Button as={Link} to="/app/requests" variant="ghost" size="sm">All requests</Button></div>
            {queue.loading ? <ListSkeleton /> : queue.error ? <ErrorState error={queue.error} onRetry={queue.reload} /> :
              items.length === 0 ? <EmptyState title="All clear">There are no active requests right now.</EmptyState> :
                <ul className="req-list">{items.slice(0, 8).map((r) => <RequestItem key={r.id} r={r} showRequester />)}</ul>}
          </div>
          {markers.length > 0 && <div className="card"><div className="card-head"><h2>Active requests map</h2></div><div className="card-body"><LazyMap markers={markers} height={320} /></div></div>}
        </div>
        {isAdmin && (
          <div className="stack">
            <div className="card"><div className="card-head"><h3>Requests, last 7 days</h3></div><div className="card-body">
              {!s ? <Skeleton h={220} /> : <Suspense fallback={<Skeleton h={220} />}><Charts data={s.last7Days} /></Suspense>}</div></div>
            <div className="card"><div className="card-head"><h3>By category</h3></div><div className="card-body">
              {!s ? <Skeleton h={120} /> : <Suspense fallback={<Skeleton h={120} />}><Distribution data={s.byCategory} /></Suspense>}</div></div>
            <div className="card"><div className="card-head"><h3>Responder workload</h3><span className="small muted">{s?.users.responders ?? 0} active</span></div><div className="card-body">
              {!s ? <Skeleton h={80} /> : s.responders.length === 0 ? <p className="muted small" style={{ margin: 0 }}>No responders yet. Promote a user from the <Link to="/app/admin/users">Users</Link> page.</p> :
                <ul style={{ listStyle: 'none', padding: 0, margin: 0 }} className="stack sm">{s.responders.map((r) => <li key={r.id} className="row between"><span>{r.name}</span><span className={`badge plain ${r.openRequests ? 'b-assigned' : 'b-neutral'}`}>{r.openRequests} open</span></li>)}</ul>}</div></div>
          </div>
        )}
      </div>
    </>
  );
}
