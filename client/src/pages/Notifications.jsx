import { Link } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { api } from '../api/client';
import { useFetch, usePolling } from '../hooks/useFetch';
import { Button, EmptyState, ErrorState, ListSkeleton, PageHeader } from '../components/ui';
import { timeAgo } from '../utils/format';

export default function Notifications() {
  const { data, error, loading, reload } = useFetch(() => api.get('/notifications?limit=50'), []);
  usePolling(() => reload(true), 15000);
  const markAll = async () => { await api.post('/notifications/read-all'); reload(true); };
  const markOne = (n) => { if (!n.read) api.post(`/notifications/${n.id}/read`).then(() => reload(true)).catch(() => {}); };
  const items = data?.items || [];
  return (
    <>
      <PageHeader title="Notifications" subtitle={data ? `${data.unreadCount} unread` : ' '} actions={<Button variant="secondary" size="sm" onClick={markAll} disabled={!data?.unreadCount}><CheckCheck size={16} /> Mark all read</Button>} />
      <div className="card">
        {loading ? <ListSkeleton rows={5} /> : error ? <ErrorState error={error} onRetry={reload} /> :
          items.length === 0 ? <EmptyState icon={Bell} title="You’re all caught up">Updates about your requests appear here.</EmptyState> : items.map((n) => {
            const body = (<><span className="unread-dot" aria-hidden="true" /><div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: n.read ? 500 : 700 }}>{n.title}</div>{n.body && <div className="muted small">{n.body}</div>}<div className="small muted">{timeAgo(n.createdAt)}</div></div></>);
            return n.requestId
              ? <Link key={n.id} to={`/app/requests/${n.requestId}`} className={`notif ${n.read ? 'read' : 'unread'}`} onClick={() => markOne(n)} style={{ textDecoration: 'none' }}>{body}</Link>
              : <div key={n.id} className={`notif ${n.read ? 'read' : 'unread'}`} onClick={() => markOne(n)}>{body}</div>;
          })}
      </div>
    </>
  );
}
