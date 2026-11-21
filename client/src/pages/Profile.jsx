import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, Trash2, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Avatar, Button, ConfirmDialog, PageHeader, Select, TextArea, TextInput, Badge } from '../components/ui';
import { BLOOD_GROUPS, ROLE_LABEL } from '../data/constants';

function useSave(setUser) {
  const [busy, setBusy] = useState(false); const [errors, setErrors] = useState({}); const [error, setError] = useState('');
  const save = async (body, msg = 'Saved') => {
    setBusy(true); setErrors({}); setError('');
    try { const r = await api.patch('/profile', body); setUser(r.user); toast.success(msg); return true; }
    catch (e) { if (e.fields && Object.keys(e.fields).length) setErrors(e.fields); else setError(e.message); return false; } finally { setBusy(false); }
  };
  return { busy, errors, error, save };
}

function ProfileTab({ user, setUser }) {
  const { busy, errors, error, save } = useSave(setUser);
  const [f, setF] = useState({ full_name: user.fullName, phone: user.phone, city: user.city || '', state: user.state || '', pincode: user.pincode || '', country: user.country || '' });
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const file = useRef(null); const [up, setUp] = useState(false);
  const upload = async (e) => {
    const img = e.target.files?.[0]; e.target.value = ''; if (!img) return;
    if (img.size > 2 * 1024 * 1024) return toast.error('Image must be 2 MB or smaller');
    const fd = new FormData(); fd.append('avatar', img); setUp(true);
    try { const r = await api.upload('/profile/avatar', fd); setUser(r.user); toast.success('Photo updated'); } catch (err) { toast.error(err.message); } finally { setUp(false); }
  };
  const removePhoto = async () => { try { const r = await api.del('/profile/avatar'); setUser(r.user); toast.success('Photo removed'); } catch (err) { toast.error(err.message); } };
  return (
    <div className="card card-pad stack">
      <div className="row wrap">
        <Avatar user={user} size="lg" />
        <div className="stack sm"><div className="row wrap">
          <Button variant="secondary" size="sm" loading={up} onClick={() => file.current.click()}><Camera size={16} /> Change photo</Button>
          {user.profileImage && <Button variant="ghost" size="sm" onClick={removePhoto}><Trash2 size={16} /> Remove</Button>}</div>
          <span className="small muted">JPG, PNG or WebP, up to 2 MB.</span>
          <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={upload} /></div>
      </div>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); save(f, 'Profile saved'); }} noValidate>
        {error && <div className="form-error" role="alert">{error}</div>}
        <div className="grid cols-2">
          <TextInput label="Full name" value={f.full_name} onChange={set('full_name')} error={errors.full_name} />
          <TextInput label="Phone" type="tel" value={f.phone} onChange={set('phone')} error={errors.phone} />
          <TextInput label="Email" value={user.email} disabled hint="Email can’t be changed." />
          <div className="field"><span className="label-text">Role</span><div style={{ paddingTop: '.5rem' }}><Badge tone="assigned" plain>{ROLE_LABEL[user.role]}</Badge></div></div>
          <TextInput label="City" value={f.city} onChange={set('city')} error={errors.city} />
          <TextInput label="State" value={f.state} onChange={set('state')} error={errors.state} />
          <TextInput label="PIN / ZIP code" value={f.pincode} onChange={set('pincode')} error={errors.pincode} />
          <TextInput label="Country" value={f.country} onChange={set('country')} error={errors.country} />
        </div>
        <div><Button type="submit" loading={busy}>Save profile</Button></div>
      </form>
    </div>
  );
}

function MedicalTab({ user, setUser }) {
  const { busy, errors, error, save } = useSave(setUser);
  const [f, setF] = useState({ blood_group: user.bloodGroup || '', medical_notes: user.medicalNotes || '' });
  return (
    <form className="card card-pad stack" onSubmit={(e) => { e.preventDefault(); save({ blood_group: f.blood_group || null, medical_notes: f.medical_notes.trim() || null }, 'Medical info saved'); }} noValidate>
      <div className="banner info"><ShieldCheck size={18} /><span>This is shared <strong>only</strong> with you, admins, and the responder assigned to one of your requests. Never include anything you wouldn’t want a responder to see.</span></div>
      {error && <div className="form-error" role="alert">{error}</div>}
      <Select label="Blood group" value={f.blood_group} onChange={(e) => setF((s) => ({ ...s, blood_group: e.target.value }))} error={errors.blood_group}><option value="">Not specified</option>{BLOOD_GROUPS.map((b) => <option key={b}>{b}</option>)}</Select>
      <TextArea label="Medical notes" maxLength={500} value={f.medical_notes} onChange={(e) => setF((s) => ({ ...s, medical_notes: e.target.value }))} error={errors.medical_notes} placeholder="Allergies, conditions, medication, anything responders should know." hint={`${f.medical_notes.length}/500`} />
      <div><Button type="submit" loading={busy}>Save medical info</Button></div>
    </form>
  );
}

function SecurityTab({ user, setUser }) {
  const { busy, save } = useSave(setUser);
  const [pw, setPw] = useState({ current_password: '', new_password: '' }); const [pwBusy, setPwBusy] = useState(false); const [pwErr, setPwErr] = useState('');
  const change = async (e) => {
    e.preventDefault(); setPwBusy(true); setPwErr('');
    try { await api.post('/profile/password', pw); toast.success('Password updated'); setPw({ current_password: '', new_password: '' }); }
    catch (err) { setPwErr(err.fields?.new_password || err.message); } finally { setPwBusy(false); }
  };
  return (
    <div className="stack">
      <div className="card card-pad stack sm">
        <h3>Location privacy</h3>
        <label className="check"><input type="checkbox" checked={user.shareLocationDefault} disabled={busy} onChange={(e) => save({ share_location_default: e.target.checked }, e.target.checked ? 'Location sharing is on by default' : 'Location sharing is off by default')} />
          <span><strong>Share my location by default when I request help</strong><span className="muted small" style={{ display: 'block' }}>Your browser still asks permission, and you can switch it off on each request. If off, location is never stored. Helpmate does not track you in the background.</span></span></label>
      </div>
      <form className="card card-pad stack" onSubmit={change} noValidate>
        <h3>Change password</h3>
        {pwErr && <div className="form-error" role="alert">{pwErr}</div>}
        <TextInput label="Current password" type="password" autoComplete="current-password" value={pw.current_password} onChange={(e) => setPw((s) => ({ ...s, current_password: e.target.value }))} />
        <TextInput label="New password" type="password" autoComplete="new-password" value={pw.new_password} onChange={(e) => setPw((s) => ({ ...s, new_password: e.target.value }))} hint="At least 8 characters with a letter and a number." />
        <div><Button type="submit" loading={pwBusy} disabled={!pw.current_password || !pw.new_password}>Update password</Button></div>
      </form>
    </div>
  );
}

function AccountTab() {
  const { setUser } = useAuth(); const nav = useNavigate();
  const [open, setOpen] = useState(false); const [password, setPassword] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const del = async () => {
    setBusy(true); setErr('');
    try { await api.post('/profile/delete', { password }); setUser(null); toast.success('Your account was deleted'); nav('/', { replace: true }); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="card card-pad stack sm" style={{ borderColor: 'var(--red-100)' }}>
      <h3 style={{ color: 'var(--red-700)' }}>Delete account</h3>
      <p className="muted" style={{ margin: 0 }}>Permanently deletes your profile, emergency contacts, requests (including stored locations), messages and notifications. This cannot be undone.</p>
      <div><Button variant="danger" onClick={() => setOpen(true)}>Delete my account</Button></div>
      {open && (
        <ConfirmDialog title="Delete your account?" danger confirmLabel="Delete permanently" loading={busy} onConfirm={del} onClose={() => { setOpen(false); setPassword(''); setErr(''); }}>
          {err && <div className="form-error" role="alert" style={{ marginBottom: '.8rem' }}>{err}</div>}
          <TextInput label="Confirm with your password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </ConfirmDialog>)}
    </div>
  );
}

export default function Profile() {
  const { user, setUser } = useAuth();
  const [tab, setTab] = useState('profile');
  const tabs = [['profile', 'Profile'], ['medical', 'Medical info'], ['security', 'Privacy & security'], ['account', 'Account']];
  return (
    <>
      <PageHeader title="Your profile" subtitle="Manage your details, privacy and account." />
      <div className="tabs" role="tablist" style={{ marginBottom: '1.25rem' }}>
        {tabs.map(([k, l]) => <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      <div style={{ maxWidth: 760 }}>
        {tab === 'profile' && <ProfileTab user={user} setUser={setUser} />}
        {tab === 'medical' && <MedicalTab user={user} setUser={setUser} />}
        {tab === 'security' && <SecurityTab user={user} setUser={setUser} />}
        {tab === 'account' && <AccountTab />}
      </div>
    </>
  );
}
