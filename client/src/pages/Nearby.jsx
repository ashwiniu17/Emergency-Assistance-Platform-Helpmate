import { useEffect, useMemo, useState } from 'react';
import { Cross, Hospital, Flame, LocateFixed, MapPinOff, Navigation, Phone, Pill, Droplets, ShieldAlert, Stethoscope } from 'lucide-react';
import { api, qs } from '../api/client';
import { useGeolocation } from '../hooks/useGeolocation';
import { Button, EmptyState, ErrorState, ListSkeleton, PageHeader } from '../components/ui';
import LazyMap from '../components/map/LazyMap';
import { formatDistance, telHref } from '../utils/format';

const TYPES = {
  hospital: { label: 'Hospitals', icon: Hospital, color: '#d92d20' },
  clinic: { label: 'Clinics', icon: Stethoscope, color: '#c4320a' },
  police: { label: 'Police', icon: ShieldAlert, color: '#175cd3' },
  fire_station: { label: 'Fire stations', icon: Flame, color: '#b54708' },
  pharmacy: { label: 'Pharmacies', icon: Pill, color: '#067647' },
  blood_bank: { label: 'Blood banks', icon: Droplets, color: '#9e1c4d' },
};

export default function Nearby() {
  const geo = useGeolocation();
  const [radius, setRadius] = useState(5000);
  const [filter, setFilter] = useState('all');
  const [state, setState] = useState({ loading: false, error: null, places: null });
  const [selected, setSelected] = useState(null);

  const search = async (coords, r = radius) => {
    setState({ loading: true, error: null, places: null });
    try { const x = await api.get(`/nearby${qs({ lat: coords.latitude, lng: coords.longitude, radius: r })}`); setState({ loading: false, error: null, places: x.places }); }
    catch (error) { setState({ loading: false, error, places: null }); }
  };
  const locate = async () => { const c = await geo.request(); if (c) search(c); };

  // If the browser already granted permission earlier, skip the click. Never prompts on its own.
  useEffect(() => {
    navigator.permissions?.query({ name: 'geolocation' }).then((p) => { if (p.state === 'granted') locate(); }).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const visible = useMemo(() => (state.places || []).filter((p) => filter === 'all' || p.type === filter), [state.places, filter]);
  const counts = useMemo(() => (state.places || []).reduce((a, p) => ({ ...a, [p.type]: (a[p.type] || 0) + 1 }), {}), [state.places]);
  const markers = visible.map((p) => ({ id: p.id, title: `${p.name}, ${TYPES[p.type].label.replace(/s$/, '')}`, lat: p.latitude, lng: p.longitude, color: TYPES[p.type].color, popup: <div><strong>{p.name}</strong><br />{TYPES[p.type].label.replace(/s$/, '')} · {formatDistance(p.distanceKm)}</div> }));
  const you = geo.coords && { lat: geo.coords.latitude, lng: geo.coords.longitude, accuracy: geo.coords.accuracy };

  return (
    <>
      <PageHeader title="Nearby help" subtitle="Hospitals, police, fire stations, pharmacies and more around you. Data from OpenStreetMap." />
      {!geo.coords && !state.loading && (
        <div className="card"><EmptyState icon={geo.status === 'denied' ? MapPinOff : LocateFixed} title={geo.status === 'denied' ? 'Location is blocked' : 'Find help near you'}
          action={<Button onClick={locate} loading={geo.status === 'requesting'}><LocateFixed size={18} /> {geo.status === 'denied' ? 'Try again' : 'Use my location'}</Button>}>
          {geo.message || 'Your location is used only to search nearby places and is not stored.'}</EmptyState></div>)}
      {geo.coords && (
        <>
          <div className="row wrap" style={{ marginBottom: '1rem' }}>
            <select className="select" style={{ width: 'auto' }} aria-label="Search radius" value={radius} onChange={(e) => { const r = Number(e.target.value); setRadius(r); search(geo.coords, r); }}>
              <option value={2000}>Within 2 km</option><option value={5000}>Within 5 km</option><option value={10000}>Within 10 km</option><option value={20000}>Within 20 km</option></select>
            <Button variant="secondary" size="sm" onClick={locate}><LocateFixed size={16} /> Refresh location</Button>
          </div>
          <div className="row wrap" style={{ marginBottom: '1rem', gap: '.5rem' }} role="group" aria-label="Filter by type">
            <button className="chip" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All ({state.places?.length || 0})</button>
            {Object.entries(TYPES).map(([k, t]) => <button key={k} className="chip" aria-pressed={filter === k} onClick={() => setFilter(k)}>{t.label} ({counts[k] || 0})</button>)}
          </div>
          <div className="card" style={{ marginBottom: '1rem' }}><div className="card-body"><LazyMap markers={markers} you={you} height={340} zoom={14} /></div></div>
          <div className="card">
            {state.loading ? <ListSkeleton rows={5} /> : state.error ? <ErrorState error={state.error} onRetry={() => search(geo.coords)} /> :
              visible.length === 0 ? <EmptyState icon={Cross} title="Nothing found">No matching places in this radius in the map data. Try a larger radius, and call 112 if you need help urgently.</EmptyState> : (
                <ul className="req-list">{visible.map((p) => { const T = TYPES[p.type]; const I = T.icon; return (
                  <li key={p.id} className="help-row" style={selected === p.id ? { background: 'var(--surface-2)' } : undefined} onMouseEnter={() => setSelected(p.id)}>
                    <span className="type-dot" style={{ background: T.color }}><I size={20} /></span>
                    <div className="main"><div className="name">{p.name}</div>
                      <div className="small muted">{T.label.replace(/s$/, '')} · {formatDistance(p.distanceKm)}{p.address ? ` · ${p.address}` : ''}</div>
                      {p.openingHours && <div className="small muted">Hours: {p.openingHours}</div>}</div>
                    <div className="row" style={{ gap: '.4rem' }}>
                      {p.phone && <a className="btn btn-secondary btn-sm" href={telHref(p.phone)} aria-label={`Call ${p.name}`}><Phone size={15} /> Call</a>}
                      <a className="btn btn-primary btn-sm" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${p.latitude},${p.longitude}`} aria-label={`Directions to ${p.name}`}><Navigation size={15} /> Go</a>
                    </div>
                  </li>); })}</ul>)}
          </div>
          <p className="small muted" style={{ marginTop: '.8rem' }}>Map data can be incomplete or out of date. Opening hours and phone numbers come from volunteers; confirm by phone when possible.</p>
        </>)}
    </>
  );
}
