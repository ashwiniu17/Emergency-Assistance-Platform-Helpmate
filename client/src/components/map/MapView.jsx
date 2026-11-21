import { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Built from CSS (no external marker images), so it works offline-first and passes strict CSP.
const pin = (color, label) => L.divIcon({
  className: 'hm-pin-wrap', iconSize: [34, 42], iconAnchor: [17, 40], popupAnchor: [0, -36],
  html: `<span class="hm-pin" style="--c:${color}"><span class="hm-pin-dot">${label || ''}</span></span>`,
});
const youIcon = L.divIcon({ className: 'hm-pin-wrap', iconSize: [20, 20], iconAnchor: [10, 10], html: '<span class="hm-you"></span>' });

function Fit({ points }) {
  const map = useMap();
  useEffect(() => {
    if (!points.length) return;
    if (points.length === 1) map.setView(points[0], 15);
    else map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 16 });
  }, [map, JSON.stringify(points)]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** markers: [{ id, lat, lng, color, label, popup (ReactNode) }]; you: {lat,lng,accuracy} */
export default function MapView({ markers = [], you, height = 360, zoom = 14 }) {
  const points = [...markers.map((m) => [m.lat, m.lng]), ...(you ? [[you.lat, you.lng]] : [])];
  const center = points[0] || [20.5937, 78.9629];
  return (
    <div className="map-box" style={{ height }}>
      <MapContainer center={center} zoom={points.length ? zoom : 4} scrollWheelZoom={false} style={{ height: '100%', width: '100%' }}>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} />
        {you && <><Marker position={[you.lat, you.lng]} icon={youIcon} title="Your location" alt="Your location"><Popup>Your location</Popup></Marker>{you.accuracy ? <Circle center={[you.lat, you.lng]} radius={Math.min(you.accuracy, 2000)} pathOptions={{ color: '#175cd3', weight: 1, fillOpacity: 0.08 }} /> : null}</>}
        {markers.map((m) => <Marker key={m.id} position={[m.lat, m.lng]} icon={pin(m.color || '#0b1f3a', m.label)} title={m.title || 'Map location'} alt={m.title || 'Map location'}>{m.popup && <Popup>{m.popup}</Popup>}</Marker>)}
        <Fit points={points} />
      </MapContainer>
    </div>
  );
}
