import { useState } from 'react';
import { Search, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, qs } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useDebounced, useFetch } from '../../hooks/useFetch';
import { Badge, Button, ConfirmDialog, EmptyState, ErrorState, ListSkeleton, PageHeader, Pagination, Avatar } from '../../components/ui';
import { ROLE_LABEL } from '../../data/constants';
import { timeAgo } from '../../utils/format';

export default function AdminUsers() {
  const { user: me } = useAuth();
  const [f, setF] = useState({ q: '', role: '', page: 1 });
  const q = useDebounced(f.q);
  const { data, error, loading, reload } = useFetch(() => api.get(`/admin/users${qs({ q, role: f.role, page: f.page, pageSize: 15 })}`), [q, f.role, f.page]);
  const [confirm, setConfirm] = useState(null); const [busy, setBusy] = useState(false);

  const update = async (u, body, msg) => {
    setBusy(true);
    try { await api.patch(`/admin/users/${u.id}`, body); toast.success(msg); setConfirm(null); reload(true); }
    catch (e) { toast.error(e.message); reload(true); } finally { setBusy(false); }
  };
  const changeRole = (u, role) => (role === 'admin' || u.role === 'admin' ? setConfirm({ u, kind: 'role', role }) : update(u, { role }, `${u.fullName} is now ${ROLE_LABEL[role].toLowerCase()}`));

  return (
    <>
      <PageHeader title="Users" subtitle="Promote responders, manage access, and review accounts." />
      <div className="card">
        <div className="toolbar">
          <div className="search"><Search size={16} /><input className="input" type="search" aria-label="Search users" placeholder="Search by name or email" value={f.q} onChange={(e) => setF((s) => ({ ...s, q: e.target.value, page: 1 }))} /></div>
          <select className="select" aria-label="Role" value={f.role} onChange={(e) => setF((s) => ({ ...s, role: e.target.value, page: 1 }))}><option value="">All roles</option>{Object.entries(ROLE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </div>
        {loading ? <ListSkeleton rows={6} /> : error ? <ErrorState error={error} onRetry={reload} /> : data.items.length === 0 ? <EmptyState icon={Users} title="No users found">Try a different search.</EmptyState> : (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>User</th><th>Role</th><th>Status</th><th>Last sign-in</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{data.items.map((u) => (
              <tr key={u.id}>
                <td><div className="row"><Avatar user={u} /><div><strong>{u.fullName}</strong>{u.id === me.id && <span className="muted"> (you)</span>}<div className="small muted">{u.email}</div></div></div></td>
                <td><select className="select" style={{ minHeight: 36, width: 'auto' }} aria-label={`Role for ${u.fullName}`} value={u.role} disabled={u.id === me.id} onChange={(e) => changeRole(u, e.target.value)}>
                  {Object.entries(ROLE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></td>
                <td>{u.isActive ? <Badge tone="resolved">Active</Badge> : <Badge tone="cancelled">Deactivated</Badge>}</td>
                <td className="small muted">{u.lastLoginAt ? timeAgo(u.lastLoginAt) : 'Never'}</td>
                <td style={{ textAlign: 'right' }}>{u.id !== me.id && (u.isActive
                  ? <Button variant="ghost" size="sm" onClick={() => setConfirm({ u, kind: 'deactivate' })}>Deactivate</Button>
                  : <Button variant="secondary" size="sm" onClick={() => update(u, { is_active: true }, `${u.fullName} reactivated`)}>Reactivate</Button>)}</td>
              </tr>))}</tbody></table></div>)}
        {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={(p) => setF((s) => ({ ...s, page: p }))} />}
      </div>
      {confirm?.kind === 'deactivate' && <ConfirmDialog title={`Deactivate ${confirm.u.fullName}?`} danger confirmLabel="Deactivate" loading={busy} onClose={() => setConfirm(null)} onConfirm={() => update(confirm.u, { is_active: false }, 'Account deactivated')}><p className="muted">They will be signed out immediately and unable to sign in until reactivated.</p></ConfirmDialog>}
      {confirm?.kind === 'role' && <ConfirmDialog title="Change role?" confirmLabel="Change role" loading={busy} onClose={() => setConfirm(null)} onConfirm={() => update(confirm.u, { role: confirm.role }, 'Role updated')}><p className="muted">{confirm.role === 'admin' ? `${confirm.u.fullName} will get full access to all requests, users and platform data.` : `${confirm.u.fullName} will lose admin access.`}</p></ConfirmDialog>}
    </>
  );
}
