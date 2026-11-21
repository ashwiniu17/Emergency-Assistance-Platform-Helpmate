import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, ShieldCheck, MailCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Button, Logo, TextInput, Field } from '../components/ui';

function AuthFrame({ title, subtitle, children, footer }) {
  return (
    <div className="auth">
      <div className="auth-brand">
        <Link to="/" aria-label="Helpmate home"><Logo light size={32} /></Link>
        <div>
          <h2>Help, organised the moment you need it.</h2>
          <p style={{ maxWidth: '40ch' }}>Alert trusted contacts, reach responders and track your request live.</p>
          <p className="row small" style={{ color: '#94a3b8' }}><ShieldCheck size={18} /> Your data is protected and your location is always your choice.</p>
        </div>
        <span className="small" style={{ color: '#94a3b8' }}>In a life-threatening emergency call 112 first.</span>
      </div>
      <div className="auth-form">
        <div className="box">
          <Link to="/" className="muted small" style={{ display: 'inline-block', marginBottom: '1.2rem' }}>← Back to home</Link>
          <h1 style={{ fontSize: '1.7rem' }}>{title}</h1>
          <p className="muted">{subtitle}</p>
          {children}
          <div className="center small muted" style={{ marginTop: '1.5rem' }}>{footer}</div>
        </div>
      </div>
    </div>
  );
}

function PasswordInput({ label, error, hint, ...p }) {
  const [show, setShow] = useState(false);
  return (
    <Field label={label} error={error} hint={hint}>
      {(a) => (
        <div style={{ position: 'relative' }}>
          <input className="input" type={show ? 'text' : 'password'} style={{ paddingRight: '2.8rem' }} {...a} {...p} />
          <button type="button" className="icon-btn" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} style={{ position: 'absolute', right: 2, top: 2 }}>
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      )}
    </Field>
  );
}

export function Login() {
  const { login } = useAuth();
  const nav = useNavigate(); const loc = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault(); setError(''); setBusy(true);
    try { await login(form.email.trim(), form.password); nav(loc.state?.from || '/app', { replace: true }); }
    catch (err) {
      if (err.code === 'email_not_verified') {
        await api.post('/auth/resend-otp', { email: form.email.trim() }).catch(() => {});
        nav(`/verify?email=${encodeURIComponent(form.email.trim())}`, { state: { notice: 'Please verify your email to continue. We sent a new code.' } });
      } else setError(err.message);
    } finally { setBusy(false); }
  };
  return (
    <AuthFrame title="Welcome back" subtitle="Sign in to your Helpmate account." footer={<>New to Helpmate? <Link to="/register">Create an account</Link></>}>
      <form className="stack" onSubmit={submit} noValidate>
        {error && <div className="form-error" role="alert">{error}</div>}
        <TextInput label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} required autoFocus />
        <PasswordInput label="Password" autoComplete="current-password" value={form.password} onChange={set('password')} required />
        <Button type="submit" block loading={busy} disabled={!form.email || !form.password}>Sign in</Button>
      </form>
    </AuthFrame>
  );
}

export function Register() {
  const nav = useNavigate();
  const [form, setForm] = useState({ full_name: '', email: '', phone: '', password: '' });
  const [errors, setErrors] = useState({}); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault(); setError(''); setErrors({}); setBusy(true);
    try {
      const r = await api.post('/auth/register', { ...form, email: form.email.trim(), full_name: form.full_name.trim() });
      nav(`/verify?email=${encodeURIComponent(r.email)}`, { state: { emailDelivered: r.emailDelivered } });
    } catch (err) {
      if (err.fields && Object.keys(err.fields).length) setErrors(err.fields); else setError(err.message);
    } finally { setBusy(false); }
  };
  return (
    <AuthFrame title="Create your account" subtitle="It takes a minute. We’ll email you a code to confirm your address." footer={<>Already registered? <Link to="/login">Sign in</Link></>}>
      <form className="stack" onSubmit={submit} noValidate>
        {error && <div className="form-error" role="alert">{error}</div>}
        <TextInput label="Full name" autoComplete="name" value={form.full_name} onChange={set('full_name')} error={errors.full_name} required />
        <TextInput label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} required />
        <TextInput label="Phone" type="tel" autoComplete="tel" placeholder="+91 98765 43210" value={form.phone} onChange={set('phone')} error={errors.phone} hint="Shared with responders and contacts only when you raise a request." required />
        <PasswordInput label="Password" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} hint="At least 8 characters with a letter and a number." required />
        <Button type="submit" block loading={busy}>Create account</Button>
      </form>
    </AuthFrame>
  );
}

export function VerifyOtp() {
  const { verifyOtp } = useAuth();
  const nav = useNavigate(); const loc = useLocation();
  const [params] = useSearchParams();
  const email = params.get('email') || '';
  const [code, setCode] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(30);

  useEffect(() => { if (!email) nav('/register', { replace: true }); }, [email, nav]);
  useEffect(() => { if (cooldown <= 0) return undefined; const t = setTimeout(() => setCooldown((c) => c - 1), 1000); return () => clearTimeout(t); }, [cooldown]);

  const submit = async (e) => {
    e?.preventDefault(); setError(''); setBusy(true);
    try { await verifyOtp(email, code); toast.success('Email verified. Welcome to Helpmate!'); nav('/app', { replace: true }); }
    catch (err) { setError(err.message); setCode(''); } finally { setBusy(false); }
  };
  const resend = async () => {
    try { await api.post('/auth/resend-otp', { email }); setCooldown(30); toast.success('A new code was sent'); }
    catch (err) { setError(err.message); if (err.code === 'otp_too_soon') setCooldown(30); }
  };
  return (
    <AuthFrame title="Check your email" subtitle={<>Enter the 6-digit code we sent to <strong>{email}</strong>.</>} footer={<Link to="/login">Back to sign in</Link>}>
      <form className="stack" onSubmit={submit}>
        {loc.state?.notice && <div className="banner info"><MailCheck size={18} />{loc.state.notice}</div>}
        {loc.state?.emailDelivered === false && <div className="banner warn" role="status">This server has no email service configured, so no email was sent. If you are the developer, the code is printed in the server console.</div>}
        {error && <div className="form-error" role="alert">{error}</div>}
        <Field label="Verification code">{(a) => <input className="input otp-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} {...a} autoFocus />}</Field>
        <Button type="submit" block loading={busy} disabled={code.length !== 6}>Verify and continue</Button>
        <Button variant="ghost" block onClick={resend} disabled={cooldown > 0}>{cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}</Button>
      </form>
    </AuthFrame>
  );
}
