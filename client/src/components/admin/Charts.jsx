import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { titleCase } from '../../utils/format';

export function TrendChart({ data }) {
  const rows = data.map((d) => ({ day: new Date(d.date + 'T00:00:00Z').toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' }), count: d.count }));
  return (
    <div className="chart-box" role="img" aria-label={`Requests over the last 7 days: ${rows.map((r) => `${r.day} ${r.count}`).join(', ')}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
          <XAxis dataKey="day" tickLine={false} axisLine={false} fontSize={12} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
          <Tooltip cursor={{ fill: '#f1f5f9' }} />
          <Bar dataKey="count" name="Requests" fill="#0b1f3a" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Distribution({ data, colors = {} }) {
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...entries.map(([, v]) => v));
  if (!entries.length) return <p className="muted small" style={{ margin: 0 }}>No data yet.</p>;
  return (
    <div className="stack sm">
      {entries.map(([k, v]) => (
        <div key={k}>
          <div className="row between small"><span>{titleCase(k)}</span><strong>{v}</strong></div>
          <div style={{ height: 8, background: 'var(--slate-100)', borderRadius: 8, overflow: 'hidden' }}>
            <div style={{ width: `${(v / max) * 100}%`, height: '100%', background: colors[k] || 'var(--navy-800)', borderRadius: 8 }} />
          </div>
        </div>
      ))}
    </div>
  );
}
