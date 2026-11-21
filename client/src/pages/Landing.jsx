import { Link } from 'react-router-dom';
import { ArrowRight, BellRing, ClipboardList, MapPinned, MessagesSquare, ShieldCheck, Users, HeartPulse, PhoneCall, Lock, Radar } from 'lucide-react';
import PublicLayout from '../components/layout/PublicLayout';
import { Button, StatusBadge, SeverityBadge } from '../components/ui';

const FEATURES = [
  { icon: ClipboardList, title: 'Structured emergency requests', text: 'Pick a category and severity, add details, and send. Requests are prioritised so the most critical are handled first.' },
  { icon: Users, title: 'Alert your trusted contacts', text: 'Contacts with an email address are notified with your details and an optional location link. You can see whether each email was actually delivered.' },
  { icon: MapPinned, title: 'Location you control', text: 'Share your location only when you choose to. If you decline, it is never stored with your request.' },
  { icon: Radar, title: 'Live tracking', text: 'Watch your request move from waiting to acknowledged, assigned and resolved, with a full timeline.' },
  { icon: MessagesSquare, title: 'Talk to your responder', text: 'Once a responder is assigned you can message them directly from the request page.' },
  { icon: HeartPulse, title: 'Nearby help & first aid', text: 'Find hospitals, police stations, pharmacies and more around you, plus 100 first-aid guides and national helplines.' },
];

export default function Landing() {
  return (
    <PublicLayout>
      <section className="hero">
        <div className="inner">
          <div>
            <span className="eyebrow"><span className="dot-live" /> Emergency coordination platform</span>
            <h1>When it matters, get help <em>organised</em> fast.</h1>
            <p className="lead">Helpmate connects you with your trusted contacts and responders, tracks every request in real time, and keeps nearby help, helplines and first-aid guidance one tap away.</p>
            <div className="row wrap" style={{ marginTop: '1.5rem' }}>
              <Button as={Link} to="/register" variant="danger" size="lg">Get started free <ArrowRight size={18} /></Button>
              <a className="btn btn-lg" style={{ color: '#fff', border: '1px solid rgba(255,255,255,.3)' }} href="tel:112"><PhoneCall size={18} /> Call 112 now</a>
            </div>
            <p className="small" style={{ color: '#94a3b8', marginTop: '1rem' }}>For life-threatening emergencies always call your local emergency number first.</p>
          </div>
          <div className="hero-card" aria-hidden="true">
            <div className="row between"><strong>Your request</strong><span className="badge b-in_progress">In progress</span></div>
            <div className="mini"><HeartPulse color="#d92d20" /><div style={{ flex: 1 }}><strong>Medical emergency</strong><div className="small muted">Created 4 min ago</div></div><SeverityBadge value="high" /></div>
            <div className="mini"><ShieldCheck color="#067647" /><div style={{ flex: 1 }}><strong>Responder assigned</strong><div className="small muted">On the way · messaging open</div></div></div>
            <div className="mini"><BellRing color="#175cd3" /><div style={{ flex: 1 }}><strong>2 contacts alerted</strong><div className="small muted">1 replied: can help</div></div></div>
            <p className="small muted" style={{ margin: '.8rem 0 0' }}>Illustrative preview</p>
          </div>
        </div>
      </section>

      <section className="section" id="how"><div className="inner">
        <div className="kicker">How it works</div><h2>Three steps from “I need help” to “help is coming”.</h2>
        <div className="grid cols-3" style={{ marginTop: '1.75rem' }}>
          {[['Describe', 'Choose what is happening and how serious it is. Two taps are enough; details are optional.'], ['Alert', 'Your request enters the responder queue and your chosen contacts are notified.'], ['Track', 'Follow progress, message your responder, and mark yourself safe when it is over.']].map(([t, d], i) => (
            <div className="card card-pad" key={t}><div className="step-num">{i + 1}</div><h3>{t}</h3><p className="muted" style={{ margin: 0 }}>{d}</p></div>))}
        </div>
      </div></section>

      <section className="section alt" id="features"><div className="inner">
        <div className="kicker">Features</div><h2>Built for clarity under pressure.</h2>
        <div className="grid cols-3" style={{ marginTop: '1.75rem' }}>
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div className="card feature" key={title}><div className="ico"><Icon size={22} /></div><h3>{title}</h3><p>{text}</p></div>))}
        </div>
      </div></section>

      <section className="section" id="safety"><div className="inner">
        <div className="card card-pad honest">
          <div className="row" style={{ alignItems: 'flex-start', gap: '1rem' }}>
            <Lock size={26} color="#d92d20" style={{ flex: 'none', marginTop: 4 }} />
            <div>
              <h2 style={{ marginBottom: '.4rem' }}>Honest about what Helpmate is.</h2>
              <p className="muted" style={{ marginBottom: '.6rem' }}>Helpmate coordinates between you, your contacts and the responders registered on the platform. <strong style={{ color: 'var(--ink)' }}>It does not automatically contact police, fire or ambulance services.</strong> If someone’s life is at risk, call 112 (or your local number) first, then use Helpmate to rally people around you.</p>
              <p className="muted" style={{ margin: 0 }}>Your data is protected with hashed passwords, role-based access, and encrypted-in-transit connections when deployed with HTTPS. Location is shared only with your explicit consent and can be removed by deleting your account at any time.</p>
            </div>
          </div>
        </div>
        <div className="center" style={{ marginTop: '2.5rem' }}>
          <h2>Ready when you need it.</h2><p className="muted">Set up your profile and emergency contacts now, while things are calm.</p>
          <Button as={Link} to="/register" size="lg">Create your free account</Button>
        </div>
      </div></section>
    </PublicLayout>
  );
}
