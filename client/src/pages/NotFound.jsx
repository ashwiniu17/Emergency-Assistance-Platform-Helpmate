import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { Button, EmptyState } from '../components/ui';

export default function NotFound({ inApp }) {
  const content = <EmptyState icon={Compass} title="Page not found" action={<Button as={Link} to={inApp ? '/app' : '/'}>Go {inApp ? 'to dashboard' : 'home'}</Button>}>The page you’re looking for doesn’t exist or has moved.</EmptyState>;
  return inApp ? content : <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>{content}</div>;
}
