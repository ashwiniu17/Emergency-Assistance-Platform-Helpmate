import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LocateFixed, PhoneCall, MapPinOff, Info } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useFetch } from '../hooks/useFetch';
import { useGeolocation } from '../hooks/useGeolocation';
import { Button, PageHeader, TextArea } from '../components/ui';
import { CATEGORIES, SEVERITIES } from '../data/constants';

export default function NewRequest() {
  const { user } = useAuth();
  const nav = useNavigate();
  const geo = useGeolocation();
  const contacts = useFetch(() => api.get('/contacts'), []);
  const [category, setCategory] = useState('');
  const [severity, setSeverity] = useState('high');
  const [description, setDescription] = useState('');
  const [share, setShare] = useState(user.shareLocationDefault);
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(null);

  // Only auto-request location if the user previously opted in via their privacy setting.
  useEffect(() => { if (user.shareLocationDefault) geo.request(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const list = contacts.data?.items || [];
  const emailable = list.filter((c) => c.email);
  const toggleShare = (on) => { setShare(on); if (on && !geo.coords) geo.request(); };
  const locationBlocked = share && !geo.coords;

  const submit = async (e) => {
    e.preventDefault(); setError(null);
    if (!category) return setError({ message: 'Choose what kind of emergency this is.' });
    if (locationBlocked) return setError({ message: geo.status === 'requesting' ? 'Still finding your location…' : 'We could not get your location. Retry it, or turn off location sharing to continue without it.' });
    setBusy(true);
    try {
      const { request } = await api.post('/requests', {
        category, severity, description: description.trim() || null,
        shareLocation: share && !!geo.coords, location: share ? geo.coords : null, notifyContacts: notify && emailable.length > 0,
      });
      toast.success('Request sent');
      nav(`/app/requests/${request.id}`, { replace: true, state: { justCreated: true } });
    } catch (err) { setError(err); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader title="Request help" subtitle="Two taps are enough. Everything else is optional." />
      <div className="banner danger" style={{ marginBottom: '1rem' }}>
        <PhoneCall size={18} /><span><strong>If someone’s life is in danger, call 112 first.</strong> Helpmate does not automatically contact emergency services. <a href="tel:112" style={{ fontWeight: 700 }}>Call 112</a></span>
      </div>
      <div className="card">
        <section className="form-section">
          <h3><span className="num">1</span> What’s happening?</h3>
          <div className="tiles" role="radiogroup" aria-label="Emergency category">
            {CATEGORIES.map(({ value, label, icon: Icon, hint }) => (
              <button type="button" key={value} role="radio" aria-checked={category === value} className="tile" onClick={() => setCategory(value)}>
                <Icon size={22} /><span>{label}<span className="sub">{hint}</span></span>
              </button>))}
          </div>
        </section>
        <section className="form-section">
          <h3><span className="num">2</span> How serious is it?</h3>
          <div className="tiles" role="radiogroup" aria-label="Severity">
            {SEVERITIES.map(({ value, label, hint }) => (
              <button type="button" key={value} role="radio" aria-checked={severity === value} className={`tile sev-${value}`} onClick={() => setSeverity(value)}>
                <span>{label}<span className="sub">{hint}</span></span>
              </button>))}
          </div>
        </section>
        <section className="form-section">
          <h3><span className="num">3</span> Details <span className="muted small" style={{ fontWeight: 500 }}>(optional)</span></h3>
          <TextArea label="What should responders know?" maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Number of people, injuries, landmarks, anything that helps." hint={`${description.length}/1000`} />
          {(user.bloodGroup || user.medicalNotes) && <p className="small muted" style={{ margin: '.6rem 0 0' }}><Info size={14} style={{ verticalAlign: '-2px' }} /> Your blood group and medical notes from your profile are shown to the responder assigned to you.</p>}
        </section>
        <section className="form-section">
          <h3><span className="num">4</span> Location</h3>
          <label className="check"><input type="checkbox" checked={share} onChange={(e) => toggleShare(e.target.checked)} />
            <span><strong>Share my current location</strong><span className="muted small" style={{ display: 'block' }}>Attached to this request only. If you turn this off, no coordinates are stored.</span></span></label>
          {share && (
            <div className="row" style={{ marginTop: '.8rem' }} role="status">
              {geo.status === 'requesting' && <><span className="spinner" style={{ width: 18, height: 18 }} /><span className="small">Finding your location…</span></>}
              {geo.status === 'granted' && <><LocateFixed size={18} color="var(--green-600)" /><span className="small">Location found (accurate to about {Math.round(geo.coords.accuracy)} m)</span></>}
              {['denied', 'error', 'unavailable'].includes(geo.status) && <><MapPinOff size={18} color="var(--red-600)" /><span className="small" style={{ color: 'var(--red-700)' }}>{geo.message}</span><Button variant="secondary" size="sm" onClick={geo.request}>Try again</Button></>}
              {geo.status === 'idle' && <Button variant="secondary" size="sm" onClick={geo.request}><LocateFixed size={16} /> Get my location</Button>}
            </div>)}
        </section>
        <section className="form-section">
          <h3><span className="num">5</span> Alert my contacts</h3>
          {contacts.loading ? <p className="muted small">Loading contacts…</p> : list.length === 0 ? (
            <p className="muted small" style={{ margin: 0 }}>You have no emergency contacts. <Link to="/app/contacts">Add one</Link> so they can be alerted next time.</p>
          ) : emailable.length === 0 ? (
            <p className="muted small" style={{ margin: 0 }}>Alerts are sent by email and none of your contacts has an email address. <Link to="/app/contacts">Add one</Link>.</p>
          ) : (<>
            <label className="check"><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
              <span><strong>Email {emailable.length} contact{emailable.length > 1 ? 's' : ''}</strong><span className="muted small" style={{ display: 'block' }}>{emailable.map((c) => c.name).join(', ')}. You’ll see whether each email was delivered.</span></span></label>
            {list.length > emailable.length && <p className="small muted" style={{ margin: '.5rem 0 0 1.85rem' }}>{list.length - emailable.length} contact(s) without an email won’t be notified.</p>}
          </>)}
        </section>
      </div>
      {error && <div className="form-error" role="alert" style={{ marginTop: '1rem' }}>{error.message} {error.code === 'active_request_exists' && <Link to="/app" style={{ fontWeight: 700 }}>View your active request</Link>}</div>}
      <div className="sticky-submit" style={{ marginTop: '1rem' }}>
        <Button type="submit" variant="danger" size="lg" block loading={busy}>Send emergency request</Button>
      </div>
    </form>
  );
}
