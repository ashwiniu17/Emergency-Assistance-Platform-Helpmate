import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, MailCheck, MailX, Navigation, PhoneCall, Send, UserCheck, UserPlus, AlertTriangle, XCircle, Play, Eye } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useFetch, usePolling } from '../hooks/useFetch';
import { Badge, Button, ConfirmDialog, ErrorState, Loading, Modal, SeverityBadge, StatusBadge, TextArea } from '../components/ui';
import { StatusTracker, SEVERITY_COLOR } from '../components/request/RequestParts';
import LazyMap from '../components/map/LazyMap';
import { categoryOf, STATUS_LABEL } from '../data/constants';
import { durationBetween, formatDateTime, telHref, timeAgo, titleCase } from '../utils/format';

const eventText = (e) => {
  if (e.type === 'created') return 'Request created';
  if (e.type === 'status_changed') return `Status changed to ${STATUS_LABEL[e.to] || e.to}`;
  if (e.type === 'assigned' || e.type === 'reassigned') return e.note || 'Responder assigned';
  return e.note || titleCase(e.type);
};
const actorLabel = (e) => (e.actorType === 'contact' ? 'Emergency contact' : e.actorName ? `${e.actorName}${e.actorType === 'admin' ? ' (admin)' : ''}` : 'Helpmate');

function Chat({ requestId, enabled, userId }) {
  const [msgs, setMsgs] = useState([]); const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const log = useRef(null); const last = useRef(0);
  const load = async () => {
    try { const { items } = await api.get(`/requests/${requestId}/messages?after=${last.current}`); if (items.length) { last.current = items[items.length - 1].id; setMsgs((m) => [...m, ...items]); } } catch { /* transient */ }
  };
  useEffect(() => { last.current = 0; setMsgs([]); load(); }, [requestId]); // eslint-disable-line react-hooks/exhaustive-deps
  usePolling(load, 5000, true);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [msgs.length]);
  const send = async (e) => {
    e.preventDefault(); if (!text.trim()) return; setBusy(true); setErr('');
    try { const { message } = await api.post(`/requests/${requestId}/messages`, { body: text.trim() }); last.current = Math.max(last.current, message.id); setMsgs((m) => [...m, message]); setText(''); }
    catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  return (
    <div className="card">
      <div className="card-head"><h3>Messages</h3><span className="small muted">{msgs.length} message{msgs.length === 1 ? '' : 's'}</span></div>
      <div className="chat-log" ref={log} role="log" aria-live="polite" aria-label="Conversation">
        {msgs.length === 0 && <p className="muted small center" style={{ margin: 'auto' }}>No messages yet.</p>}
        {msgs.map((m) => (
          <div key={m.id} className={`msg ${m.senderId === userId ? 'mine' : ''}`}>
            <div className="who">{m.senderId === userId ? 'You' : `${m.senderName}${m.senderRole !== 'user' ? ` · ${m.senderRole}` : ''}`} · {timeAgo(m.createdAt)}</div>{m.body}
          </div>))}
      </div>
      {enabled ? (
        <form className="chat-form" onSubmit={send}>
          <input className="input" aria-label="Message" placeholder="Write a message" maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
          <Button type="submit" loading={busy} disabled={!text.trim()} aria-label="Send message"><Send size={18} /></Button>
        </form>) : <p className="small muted center" style={{ padding: '.8rem', margin: 0 }}>Messaging is closed because this request is finished.</p>}
      {err && <div className="form-error" role="alert" style={{ margin: '0 .75rem .75rem' }}>{err}</div>}
    </div>
  );
}

export default function RequestDetail() {
  const { id } = useParams(); const { user } = useAuth(); const loc = useLocation();
  const { data: r, error, loading, reload } = useFetch(() => api.get(`/requests/${id}`).then((x) => x.request), [id]);
  const open = r && ['pending', 'acknowledged', 'assigned', 'in_progress'].includes(r.status);
  usePolling(() => reload(true), 6000, !!open);
  const [busy, setBusy] = useState(''); const [dialog, setDialog] = useState(null); const [reason, setReason] = useState('');
  const [responders, setResponders] = useState([]); const [pick, setPick] = useState('');

  const act = async (key, fn, ok) => {
    setBusy(key);
    try { await fn(); toast.success(ok); setDialog(null); setReason(''); await reload(true); }
    catch (e) { toast.error(e.message); if (e.status === 404 || e.status === 409) reload(true); } finally { setBusy(''); }
  };
  const status = (s, note) => api.patch(`/requests/${id}/status`, { status: s, note });
  const openAssign = async () => {
    setDialog('assign');
    try { const x = await api.get('/admin/responders'); setResponders(x.items); setPick(x.items.find((i) => i.id !== r.assignedResponder?.id)?.id?.toString() || ''); } catch (e) { toast.error(e.message); }
  };

  if (loading) return <Loading />;
  if (error) return <ErrorState title={error.status === 404 ? 'Request not found' : 'Could not load request'} error={error.status === 404 ? { message: 'It may have been removed, or you may not have access to it.' } : error} onRetry={error.status === 404 ? null : reload} />;

  const p = r.permissions; const cat = categoryOf(r.category); const Icon = cat.icon;
  const isStaff = user.role !== 'user';
  const canChat = p.isOwner || user.role === 'admin' || p.isAssignedResponder;
  const marker = r.location && [{ id: r.id, title: 'Emergency location', lat: r.location.latitude, lng: r.location.longitude, color: SEVERITY_COLOR[r.severity], label: '!', popup: <strong>{cat.label}</strong> }];

  return (
    <>
      <Link to="/app/requests" className="row small muted" style={{ marginBottom: '.8rem', display: 'inline-flex' }}><ArrowLeft size={16} /> Back to requests</Link>
      {loc.state?.justCreated && p.isOwner && (
        <div className="banner info" style={{ marginBottom: '1rem' }} role="status"><CheckCircle2 size={18} /><span><strong>Your request was sent.</strong> It is now in the responder queue. This page updates live. Keep it open and keep your phone nearby.</span></div>)}

      <div className="row between wrap" style={{ marginBottom: '1rem' }}>
        <div className="row"><Icon size={30} color="var(--navy-900)" /><div><h1 style={{ margin: 0 }}>{cat.label} emergency</h1><span className="small muted">Opened {timeAgo(r.createdAt)} · #{r.id.slice(0, 8)}</span></div></div>
        <div className="row">{open && <span className="row small muted"><span className="dot-live" /> Live</span>}<SeverityBadge value={r.severity} /><StatusBadge value={r.status} /></div>
      </div>

      <div className="detail-grid">
        <div className="stack">
          <div className="card"><div className={`sev-banner ${r.severity}`} /><div className="card-body"><StatusTracker status={r.status} />
            {r.status === 'resolved' && <p className="small muted center" style={{ margin: '1rem 0 0' }}>Resolved in {durationBetween(r.createdAt, r.resolvedAt)}</p>}</div></div>

          {p.isOwner && open && (
            <div className="banner warn"><AlertTriangle size={18} /><span><strong>Helpmate has not contacted emergency services.</strong> If you are in danger, call 112 now. <a href="tel:112" style={{ fontWeight: 700 }}>Call 112</a></span></div>)}

          <div className="card"><div className="card-head"><h3>Details</h3></div><div className="card-body">
            <dl className="kv">
              <dt>Category</dt><dd>{cat.label}</dd>
              <dt>Description</dt><dd>{r.description || <span className="muted">None provided</span>}</dd>
              <dt>Requester</dt><dd>{r.requester.name}</dd>
              {r.requester.phone && <><dt>Phone</dt><dd><a href={telHref(r.requester.phone)}>{r.requester.phone}</a></dd></>}
              {r.requester.bloodGroup && <><dt>Blood group</dt><dd>{r.requester.bloodGroup}</dd></>}
              {r.requester.medicalNotes && <><dt>Medical notes</dt><dd>{r.requester.medicalNotes}</dd></>}
              <dt>Responder</dt><dd>{r.assignedResponder ? r.assignedResponder.name : <span className="muted">Not assigned yet</span>}</dd>
              <dt>Created</dt><dd>{formatDateTime(r.createdAt)}</dd>
              {r.acknowledgedAt && <><dt>Acknowledged</dt><dd>{formatDateTime(r.acknowledgedAt)} <span className="muted">({durationBetween(r.createdAt, r.acknowledgedAt)} after creation)</span></dd></>}
              {r.resolvedAt && <><dt>{r.status === 'cancelled' ? 'Cancelled' : 'Resolved'}</dt><dd>{formatDateTime(r.resolvedAt)}</dd></>}
              {r.cancelReason && <><dt>Cancel reason</dt><dd>{r.cancelReason}</dd></>}
            </dl></div></div>

          <div className="card"><div className="card-head"><h3>Location</h3>
            {r.location && <div className="row"><a className="btn btn-secondary btn-sm" href={r.location.mapUrl} target="_blank" rel="noopener noreferrer">OpenStreetMap</a>
              {isStaff && <a className="btn btn-secondary btn-sm" href={`https://www.google.com/maps/dir/?api=1&destination=${r.location.latitude},${r.location.longitude}`} target="_blank" rel="noopener noreferrer"><Navigation size={14} /> Directions</a>}</div>}</div>
            <div className="card-body">{r.location ? <><LazyMap markers={marker} height={280} zoom={16} />{r.location.accuracy != null && <p className="small muted" style={{ margin: '.6rem 0 0' }}>Accurate to about {r.location.accuracy} m</p>}</> : <p className="muted" style={{ margin: 0 }}>The requester chose not to share their location.</p>}</div></div>

          {r.contactNotifications && (
            <div className="card"><div className="card-head"><h3>Emergency contacts</h3></div>
              {r.contactNotifications.length === 0 ? <p className="muted small" style={{ padding: '1.25rem', margin: 0 }}>No contacts were alerted for this request.</p> : (
                <ul className="req-list">{r.contactNotifications.map((c) => (
                  <li key={c.id} className="help-row">
                    {c.deliveryStatus === 'sent' ? <MailCheck color="var(--green-600)" /> : <MailX color={c.deliveryStatus === 'pending' ? 'var(--ink-4)' : 'var(--red-600)'} />}
                    <div className="main"><div className="name">{c.name}</div>
                      <div className="small muted">{c.deliveryStatus === 'sent' ? 'Email delivered to mail server' : c.deliveryStatus === 'pending' ? 'Sending…' : c.deliveryStatus === 'skipped' ? 'Not notified: no email address' : `Not delivered: ${c.deliveryError || 'error'}`}</div></div>
                    {c.response === 'available' && <Badge tone="resolved">Can help</Badge>}{c.response === 'unavailable' && <Badge tone="cancelled">Can’t help</Badge>}{c.response === 'none' && c.deliveryStatus === 'sent' && <Badge tone="pending" plain>No reply yet</Badge>}
                  </li>))}</ul>)}</div>)}
        </div>

        <div className="stack">
          {open && (p.canAcknowledge || p.canClaim || p.canStart || p.canResolve || p.canCancel || p.canAssign) && (
            <div className="card"><div className="card-head"><h3>Actions</h3></div><div className="card-body stack sm">
              {p.canClaim && <Button variant="success" block loading={busy === 'claim'} onClick={() => act('claim', () => api.post(`/requests/${id}/claim`), 'You took this request')}><UserCheck size={18} /> Take this request</Button>}
              {p.canAcknowledge && !p.canClaim && <Button variant="secondary" block loading={busy === 'ack'} onClick={() => act('ack', () => status('acknowledged'), 'Acknowledged')}><Eye size={18} /> Acknowledge</Button>}
              {p.canClaim && p.canAcknowledge && <Button variant="secondary" block loading={busy === 'ack'} onClick={() => act('ack', () => status('acknowledged'), 'Marked as seen')}><Eye size={18} /> Mark as seen</Button>}
              {p.canStart && <Button block loading={busy === 'start'} onClick={() => act('start', () => status('in_progress'), 'Response started')}><Play size={18} /> Start response</Button>}
              {p.canAssign && <Button variant="secondary" block onClick={openAssign}><UserPlus size={18} /> {r.assignedResponder ? 'Reassign responder' : 'Assign responder'}</Button>}
              {p.canResolve && <Button variant="success" block onClick={() => setDialog('resolve')}><CheckCircle2 size={18} /> {p.isOwner ? 'I’m safe: mark resolved' : 'Mark resolved'}</Button>}
              {p.canCancel && <Button variant="ghost" block onClick={() => setDialog('cancel')}><XCircle size={18} /> Cancel request</Button>}
              {p.isOwner && <a className="btn btn-danger btn-block" href="tel:112"><PhoneCall size={18} /> Call 112</a>}
            </div></div>)}

          {canChat && <Chat requestId={id} enabled={p.canMessage} userId={user.id} />}

          <div className="card"><div className="card-head"><h3>Timeline</h3></div><div className="card-body">
            <ol className="timeline">{[...r.timeline].reverse().map((e) => (
              <li key={e.id}><div><strong>{eventText(e)}</strong></div><div className="when">{actorLabel(e)} · {formatDateTime(e.createdAt)}{e.type === 'status_changed' && e.note ? ` · “${e.note}”` : ''}</div></li>))}</ol></div></div>
        </div>
      </div>

      {dialog === 'cancel' && (
        <ConfirmDialog title="Cancel this request?" danger confirmLabel="Cancel request" loading={busy === 'cancel'} onClose={() => setDialog(null)}
          onConfirm={() => act('cancel', () => api.post(`/requests/${id}/cancel`, { reason: reason.trim() || null }), 'Request cancelled')}>
          <p className="muted">Responders will stop working on it. You can send a new request any time.</p>
          <TextArea label="Reason (optional)" maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. False alarm, help already arrived" />
        </ConfirmDialog>)}
      {dialog === 'resolve' && (
        <ConfirmDialog title={p.isOwner ? 'Are you safe now?' : 'Mark as resolved?'} confirmLabel="Mark resolved" loading={busy === 'resolve'} onClose={() => setDialog(null)}
          onConfirm={() => act('resolve', () => status('resolved', reason.trim() || null), 'Request resolved')}>
          <p className="muted">{p.isOwner ? 'This closes your request and lets everyone know you no longer need help.' : 'This closes the request and notifies the requester.'}</p>
          <TextArea label="Note (optional)" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
        </ConfirmDialog>)}
      {dialog === 'assign' && (
        <Modal title="Assign a responder" onClose={() => setDialog(null)} footer={<>
          <Button variant="secondary" onClick={() => setDialog(null)}>Cancel</Button>
          <Button disabled={!pick} loading={busy === 'assign'} onClick={() => act('assign', () => api.post(`/requests/${id}/assign`, { responderId: Number(pick) }), 'Responder assigned')}>Assign</Button></>}>
          {responders.length === 0 ? <p className="muted">There are no active responders yet. Promote a user to the responder role on the Users page.</p> : (
            <div className="field"><label htmlFor="rsp">Responder</label>
              <select id="rsp" className="select" value={pick} onChange={(e) => setPick(e.target.value)}>
                {responders.map((x) => <option key={x.id} value={x.id} disabled={x.id === r.assignedResponder?.id}>{x.name}{x.id === r.assignedResponder?.id ? ' (current)' : ''}</option>)}</select></div>)}
        </Modal>)}
    </>
  );
}
