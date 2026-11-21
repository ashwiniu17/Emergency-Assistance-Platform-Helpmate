import { useState } from 'react';
import { Mail, Pencil, Phone, Plus, Trash2, Users, AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { Avatar, Button, ConfirmDialog, EmptyState, ErrorState, ListSkeleton, Modal, PageHeader, TextInput } from '../components/ui';
import { telHref } from '../utils/format';

const EMPTY = { name: '', phone: '', email: '', relation: '' };

function ContactForm({ initial, onClose, onSaved }) {
  const [f, setF] = useState(initial ? { ...EMPTY, ...initial, email: initial.email || '', relation: initial.relation || '' } : EMPTY);
  const [errors, setErrors] = useState({}); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErrors({}); setError('');
    try {
      const body = { name: f.name, phone: f.phone, email: f.email.trim(), relation: f.relation };
      if (initial) await api.put(`/contacts/${initial.id}`, body); else await api.post('/contacts', body);
      toast.success(initial ? 'Contact updated' : 'Contact added'); onSaved();
    } catch (err) { if (err.fields && Object.keys(err.fields).length) setErrors(err.fields); else setError(err.message); } finally { setBusy(false); }
  };
  return (
    <Modal title={initial ? 'Edit contact' : 'Add emergency contact'} onClose={onClose}>
      <form className="stack" onSubmit={submit} noValidate>
        {error && <div className="form-error" role="alert">{error}</div>}
        <TextInput label="Name" value={f.name} onChange={set('name')} error={errors.name} required />
        <TextInput label="Phone" type="tel" value={f.phone} onChange={set('phone')} error={errors.phone} placeholder="+91 98765 43210" required />
        <TextInput label="Email" type="email" value={f.email} onChange={set('email')} error={errors.email} hint="Alerts are sent by email, so add one for this person to be notified." />
        <TextInput label="Relationship" value={f.relation} onChange={set('relation')} error={errors.relation} placeholder="Mother, friend, neighbour…" />
        <div className="row" style={{ justifyContent: 'flex-end' }}><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={busy}>{initial ? 'Save changes' : 'Add contact'}</Button></div>
      </form>
    </Modal>
  );
}

export default function Contacts() {
  const { data, error, loading, reload } = useFetch(() => api.get('/contacts'), []);
  const [editing, setEditing] = useState(null); // null | 'new' | contact
  const [deleting, setDeleting] = useState(null); const [busy, setBusy] = useState(false);
  const items = data?.items || [];
  const remove = async () => {
    setBusy(true);
    try { await api.del(`/contacts/${deleting.id}`); toast.success('Contact removed'); setDeleting(null); reload(true); } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHeader title="Emergency contacts" subtitle="People who can be alerted when you send a request (up to 10)." actions={<Button onClick={() => setEditing('new')} disabled={items.length >= 10}><Plus size={18} /> Add contact</Button>} />
      {items.length > 0 && !items.some((c) => c.email) && <div className="banner warn" style={{ marginBottom: '1rem' }}><AlertTriangle size={18} /><span>No contact has an email address yet, so nobody would be notified. Edit a contact to add one.</span></div>}
      <div className="card">
        {loading ? <ListSkeleton rows={3} /> : error ? <ErrorState error={error} onRetry={reload} /> :
          items.length === 0 ? <EmptyState icon={Users} title="No contacts yet" action={<Button onClick={() => setEditing('new')}><Plus size={18} /> Add your first contact</Button>}>Add trusted people so they can be alerted if you need help.</EmptyState> : (
            <ul className="req-list">{items.map((c) => (
              <li key={c.id} className="help-row">
                <Avatar user={{ fullName: c.name }} />
                <div className="main"><div className="name">{c.name} {c.relation && <span className="muted" style={{ fontWeight: 500 }}>· {c.relation}</span>}</div>
                  <div className="small muted row wrap" style={{ gap: '.9rem' }}><a href={telHref(c.phone)}><Phone size={13} style={{ verticalAlign: '-2px' }} /> {c.phone}</a>
                    {c.email ? <span><Mail size={13} style={{ verticalAlign: '-2px' }} /> {c.email}</span> : <span style={{ color: 'var(--amber-600)' }}>No email: won’t be alerted</span>}</div></div>
                <div className="row" style={{ gap: '.2rem' }}>
                  <button className="icon-btn" aria-label={`Edit ${c.name}`} onClick={() => setEditing(c)}><Pencil size={18} /></button>
                  <button className="icon-btn" aria-label={`Delete ${c.name}`} onClick={() => setDeleting(c)}><Trash2 size={18} /></button></div>
              </li>))}</ul>)}
      </div>
      {editing && <ContactForm initial={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(true); }} />}
      {deleting && <ConfirmDialog title="Remove contact?" danger confirmLabel="Remove" loading={busy} onConfirm={remove} onClose={() => setDeleting(null)}><p className="muted">{deleting.name} will no longer be alerted when you send a request.</p></ConfirmDialog>}
    </>
  );
}
