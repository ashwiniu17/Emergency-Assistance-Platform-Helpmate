import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { CheckCircle2, HandHeart, XCircle, MapPin, AlertTriangle, PhoneCall } from 'lucide-react';
import { api } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { Button, ErrorState, Loading, Logo } from '../components/ui';
import { titleCase } from '../utils/format';

/** Public page opened from the email sent to an emergency contact. No account needed. */
export default function Respond() {
  const { token } = useParams();
  const { data, error, loading, reload } = useFetch(() => api.get(`/respond/${encodeURIComponent(token)}`), [token]);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [done, setDone] = useState(null);

  const send = async (response) => {
    setBusy(true); setErr('');
    try { await api.post(`/respond/${encodeURIComponent(token)}`, { response }); setDone(response); reload(true); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const answered = done || (data && data.response !== 'none' ? data.response : null);

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '1.25rem', background: 'var(--canvas)' }}>
      <div className="card" style={{ width: 'min(520px, 100%)', padding: '1.75rem' }}>
        <div style={{ marginBottom: '1.25rem' }}><Link to="/" aria-label="Helpmate"><Logo /></Link></div>
        {loading && <Loading />}
        {error && <ErrorState title="This link isn’t valid" error={error} />}
        {data && (
          <div className="stack">
            <h1 style={{ fontSize: '1.5rem', marginBottom: 0 }}>{data.requesterName} may need help</h1>
            <p className="muted" style={{ margin: 0 }}>Hi {data.contactName}, you are listed as an emergency contact. They reported a <strong>{titleCase(data.category)}</strong> emergency ({data.severity} severity).</p>
            {data.mapUrl && <a href={data.mapUrl} target="_blank" rel="noopener noreferrer" className="btn btn-secondary"><MapPin size={18} /> View shared location</a>}
            {data.closed ? (
              <div className="banner info"><CheckCircle2 size={18} />This request is now closed. Thank you for being there.</div>
            ) : answered ? (
              <div className="form-ok" role="status">{answered === 'available' ? 'Thanks. We let them know you can help. Please try to reach them directly.' : 'Thanks for letting them know you cannot help right now.'}</div>
            ) : (
              <>
                {err && <div className="form-error" role="alert">{err}</div>}
                <div className="stack sm">
                  <Button variant="success" size="lg" block loading={busy} onClick={() => send('available')}><HandHeart size={20} /> I can help</Button>
                  <Button variant="secondary" block disabled={busy} onClick={() => send('unavailable')}><XCircle size={18} /> I can’t help right now</Button>
                </div>
              </>
            )}
            <div className="banner warn"><AlertTriangle size={18} /><span>If this could be life-threatening, call your local emergency number (112 in India). Helpmate does not contact emergency services automatically.</span></div>
            <a className="btn btn-danger" href="tel:112"><PhoneCall size={18} /> Call 112</a>
          </div>
        )}
      </div>
    </div>
  );
}
