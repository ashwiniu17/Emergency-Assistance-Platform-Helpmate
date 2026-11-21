import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Button, Logo } from '../ui';

export default function PublicLayout({ children }) {
  const { user } = useAuth();
  return (
    <>
      <header className="pub-header">
        <div className="inner">
          <Link to="/" aria-label="Helpmate home"><Logo /></Link>
          <nav className="pub-nav" aria-label="Main">
            <a href="/#how">How it works</a><a href="/#features">Features</a><a href="/#safety">Safety</a><Link to="/faq">FAQ</Link>
          </nav>
          <div style={{ flex: 1 }} />
          {user ? <Button as={Link} to="/app" size="sm">Open app</Button> : (<>
            <Button as={Link} to="/login" variant="ghost" size="sm">Sign in</Button>
            <Button as={Link} to="/register" size="sm">Create account</Button></>)}
        </div>
      </header>
      {children}
      <footer className="pub-footer">
        <div className="inner" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'space-between' }}>
          <div><Logo light size={26} /><p style={{ margin: '.6rem 0 0', maxWidth: '46ch' }}>Helpmate does not replace emergency services. In a life-threatening emergency, call your local emergency number first (112 in India).</p></div>
          <div style={{ display: 'flex', gap: '1.25rem' }}><Link to="/faq">FAQ</Link><Link to="/login">Sign in</Link><Link to="/register">Register</Link></div>
        </div>
      </footer>
    </>
  );
}
