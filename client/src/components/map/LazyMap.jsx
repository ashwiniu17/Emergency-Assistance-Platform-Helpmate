import { lazy, Suspense } from 'react';
import { Skeleton } from '../ui';

const MapView = lazy(() => import('./MapView'));
export default function LazyMap(props) {
  return <Suspense fallback={<Skeleton h={props.height || 360} />}><MapView {...props} /></Suspense>;
}
