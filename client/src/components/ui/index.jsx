import { useEffect, useId, useRef } from 'react';
import { AlertTriangle, Inbox, X } from 'lucide-react';
import { STATUS_LABEL, SEVERITIES } from '../../data/constants';
import { initials } from '../../utils/format';

export function Logo({ size = 32, light = false }) {
  return (
    <span className="logo" style={{ display: 'inline-flex', alignItems: 'center', gap: '.55rem', color: light ? '#fff' : 'var(--navy-900)' }}>
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="16" fill={light ? '#fff' : '#0b1f3a'} />
        <path d="M32 12c-8.8 0-16 6.9-16 15.5C16 38 32 52 32 52s16-14 16-24.5C48 18.9 40.8 12 32 12z" fill="#d92d20" />
        <path d="M32 20v14M25 27h14" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" />
      </svg>
      <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: size * 0.62, letterSpacing: '-.02em' }}>Helpmate</span>
    </span>
  );
}

export function Button({ variant = 'primary', size, block, loading, children, className = '', as: Tag = 'button', ...rest }) {
  const cls = ['btn', `btn-${variant}`, size && `btn-${size}`, block && 'btn-block', className].filter(Boolean).join(' ');
  const extra = Tag === 'button' ? { type: rest.type || 'button', disabled: loading || rest.disabled } : {};
  return <Tag className={cls} {...rest} {...extra}>{loading && <span className="spinner" aria-hidden="true" />}{children}</Tag>;
}

export function Field({ label, error, hint, children, id }) {
  const auto = useId(); const fid = id || auto;
  const child = typeof children === 'function' ? children({ id: fid, 'aria-invalid': error ? 'true' : undefined, 'aria-describedby': error ? `${fid}-err` : hint ? `${fid}-hint` : undefined }) : children;
  return (
    <div className="field">
      {label && <label htmlFor={fid}>{label}</label>}
      {child}
      {error ? <span className="error" id={`${fid}-err`} role="alert">{error}</span> : hint ? <span className="hint" id={`${fid}-hint`}>{hint}</span> : null}
    </div>
  );
}
export const TextInput = ({ label, error, hint, id, ...p }) => <Field label={label} error={error} hint={hint} id={id}>{(a) => <input className="input" {...a} {...p} />}</Field>;
export const TextArea = ({ label, error, hint, id, ...p }) => <Field label={label} error={error} hint={hint} id={id}>{(a) => <textarea className="textarea" {...a} {...p} />}</Field>;
export const Select = ({ label, error, hint, id, children, ...p }) => <Field label={label} error={error} hint={hint} id={id}>{(a) => <select className="select" {...a} {...p}>{children}</select>}</Field>;

export const SeverityBadge = ({ value }) => <span className={`badge b-${value}`}>{SEVERITIES.find((s) => s.value === value)?.label || value}</span>;
export const StatusBadge = ({ value }) => <span className={`badge b-${value}`}>{STATUS_LABEL[value] || value}</span>;
export const Badge = ({ tone = 'neutral', children, plain }) => <span className={`badge b-${tone} ${plain ? 'plain' : ''}`}>{children}</span>;

export function Avatar({ user, size, className = '' }) {
  return <span className={`avatar ${size || ''} ${className}`} aria-hidden="true">{user?.profileImage ? <img src={user.profileImage} alt="" /> : initials(user?.fullName || user?.name)}</span>;
}

export function Modal({ title, children, footer, onClose, labelledBy }) {
  const ref = useRef(null); const tid = useId();
  useEffect(() => {
    const prev = document.activeElement;
    const el = ref.current;
    el?.querySelector('input, textarea, select, button.btn-primary, button.btn-danger, button')?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
      if (e.key === 'Tab' && el) { // keep focus inside the dialog
        const f = [...el.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled), select, textarea')];
        if (!f.length) return;
        const first = f[0]; const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby={labelledBy || tid} ref={ref}>
        <div className="modal-head row between"><h2 id={tid}>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={20} /></button></div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, children, confirmLabel = 'Confirm', danger, loading, onConfirm, onClose }) {
  return (
    <Modal title={title} onClose={onClose} footer={<>
      <Button variant="secondary" onClick={onClose} disabled={loading}>Cancel</Button>
      <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>{confirmLabel}</Button>
    </>}>{children}</Modal>
  );
}

export function Loading({ label = 'Loading…' }) {
  return <div className="page-loading" role="status" aria-live="polite"><span className="spinner" /><span className="sr-only">{label}</span></div>;
}
export function EmptyState({ icon: Icon = Inbox, title, children, action }) {
  return <div className="state"><div className="state-icon"><Icon size={26} /></div><h3>{title}</h3>{children && <p>{children}</p>}{action}</div>;
}
export function ErrorState({ error, onRetry, title = 'Something went wrong' }) {
  return (
    <div className="state error" role="alert"><div className="state-icon"><AlertTriangle size={26} /></div><h3>{title}</h3>
      <p>{error?.message || 'Please try again.'}</p>{onRetry && <Button variant="secondary" size="sm" onClick={() => onRetry()}>Try again</Button>}</div>
  );
}
export const Skeleton = ({ h = 16, w = '100%', style }) => <div className="skeleton" style={{ height: h, width: w, ...style }} aria-hidden="true" />;
export const ListSkeleton = ({ rows = 4 }) => <div className="stack" style={{ padding: '1.25rem' }} aria-busy="true">{Array.from({ length: rows }, (_, i) => <Skeleton key={i} h={44} />)}</div>;

export function Pagination({ page, pageSize, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  return (
    <div className="pagination">
      <span>{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}</span>
      <div className="row"><Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
        <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</Button></div>
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="row between wrap" style={{ marginBottom: '1.25rem', alignItems: 'flex-end' }}>
      <div><h1 style={{ marginBottom: '.2rem' }}>{title}</h1>{subtitle && <p className="muted" style={{ margin: 0 }}>{subtitle}</p>}</div>
      {actions && <div className="row wrap">{actions}</div>}
    </div>
  );
}
