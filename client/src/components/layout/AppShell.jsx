import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, Link } from 'react-router-dom';
import { Home, ListChecks, MapPin, Users, UserCircle, Phone, BookHeart, Bell, LogOut, LayoutDashboard, HelpCircle, ShieldCheck, Inbox, PhoneCall } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../api/client';
import { usePolling } from '../../hooks/useFetch';
import { Avatar, Logo } from '../ui';
import { ROLE_LABEL } from '../../data/constants';

const NAV = {
  user: [
    { to: '/app', label: 'Home', icon: Home, end: true, mobile: true },
    { to: '/app/requests', label: 'My requests', icon: ListChecks, mobile: true },
    { to: '/app/nearby', label: 'Nearby help', icon: MapPin, mobile: true },
    { to: '/app/contacts', label: 'Contacts', icon: Users, mobile: true },
    { to: '/app/helplines', label: 'Helplines', icon: Phone },
    { to: '/app/first-aid', label: 'First aid', icon: BookHeart },
    { to: '/app/faq', label: 'Help & FAQ', icon: HelpCircle },
    { to: '/app/profile', label: 'Profile', icon: UserCircle, mobile: true },
  ],
  responder: [
    { to: '/app', label: 'Dashboard', icon: LayoutDashboard, end: true, mobile: true },
    { to: '/app/requests', label: 'Requests', icon: ListChecks, mobile: true },
    { to: '/app/nearby', label: 'Nearby help', icon: MapPin, mobile: true },
    { to: '/app/notifications', label: 'Alerts', icon: Bell, mobile: true },
    { to: '/app/helplines', label: 'Helplines', icon: Phone },
    { to: '/app/first-aid', label: 'First aid', icon: BookHeart },
    { to: '/app/profile', label: 'Profile', icon: UserCircle, mobile: true },
  ],
  admin: [
    { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true, mobile: true },
    { to: '/app/requests', label: 'Requests', icon: ListChecks, mobile: true },
    { to: '/app/admin/users', label: 'Users', icon: ShieldCheck, mobile: true },
    { to: '/app/notifications', label: 'Alerts', icon: Bell, mobile: true },
    { to: '/app/nearby', label: 'Nearby help', icon: MapPin },
    { to: '/app/helplines', label: 'Helplines', icon: Phone },
    { to: '/app/profile', label: 'Profile', icon: UserCircle, mobile: true },
  ],
};

export default function AppShell() {
  const { user, logout } = useAuth();
  const nav = useNavigate(); const loc = useLocation();
  const [unread, setUnread] = useState(0);
  const items = NAV[user.role];

  const refreshUnread = () => api.get('/notifications?limit=1').then((r) => setUnread(r.unreadCount)).catch(() => {});
  useEffect(() => { refreshUnread(); }, [loc.pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  usePolling(refreshUnread, 20000);

  const out = async () => { await logout(); nav('/', { replace: true }); };

  return (
    <div className="shell">
      <a href="#main" className="skip-link">Skip to content</a>
      <aside className="sidebar" aria-label="Primary">
        <Link to="/app" className="sidebar-logo" aria-label="Helpmate home"><Logo light size={30} /></Link>
        <nav className="sidebar-nav">
          {items.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className="nav-item"><Icon size={19} /><span>{label}</span></NavLink>
          ))}
          {user.role === 'user' && (
            <NavLink to="/app/notifications" className="nav-item"><Bell size={19} /><span>Notifications</span>{unread > 0 && <span className="nav-count">{unread}</span>}</NavLink>
          )}
        </nav>
        <div className="sidebar-foot">
          <div className="row" style={{ gap: '.7rem' }}>
            <Avatar user={user} />
            <div style={{ minWidth: 0 }}>
              <div className="sidebar-name">{user.fullName}</div>
              <div className="sidebar-role">{ROLE_LABEL[user.role]}</div>
            </div>
          </div>
          <button className="nav-item" onClick={out} style={{ width: '100%', border: 0, background: 'none', cursor: 'pointer', marginTop: '.5rem' }}><LogOut size={19} /><span>Sign out</span></button>
        </div>
      </aside>

      <div className="content-col">
        <header className="topbar">
          <Link to="/app" className="topbar-logo" aria-label="Helpmate home"><Logo size={28} /></Link>
          <div className="topbar-spacer" />
          {user.role === 'user' && <a className="btn btn-sm btn-secondary call-112" href="tel:112"><PhoneCall size={16} />Call 112</a>}
          <Link to="/app/notifications" className="icon-btn" aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}>
            <Bell size={21} />{unread > 0 && <span className="bell-count">{unread > 9 ? '9+' : unread}</span>}
          </Link>
          <button className="icon-btn topbar-signout" onClick={out} aria-label="Sign out"><LogOut size={20} /></button>
        </header>
        <main id="main" className="main" tabIndex={-1}><Outlet /></main>
      </div>

      <nav className="bottom-nav" aria-label="Primary mobile">
        {items.filter((i) => i.mobile).map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className="bn-item"><Icon size={22} /><span>{label.replace('My requests', 'Requests').replace('Nearby help', 'Nearby')}</span></NavLink>
        ))}
      </nav>
    </div>
  );
}
