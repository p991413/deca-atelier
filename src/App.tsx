import { lazy, Suspense } from 'react';
import { Header } from './components/Header';
import { useRoute } from './hooks/useRoute';
import { Home } from './pages/Home';

/* each exhibit pulls its own engine in — the shell door should open instantly */
const PalettePage = lazy(() => import('./pages/PalettePage').then((m) => ({ default: m.PalettePage })));
const ThreePage = lazy(() => import('./pages/ThreePage').then((m) => ({ default: m.ThreePage })));
const AnimePage = lazy(() => import('./pages/AnimePage').then((m) => ({ default: m.AnimePage })));
const TweenPage = lazy(() => import('./pages/TweenPage').then((m) => ({ default: m.TweenPage })));
const AmmoPage = lazy(() => import('./pages/AmmoPage').then((m) => ({ default: m.AmmoPage })));
const TslPage = lazy(() => import('./pages/TslPage').then((m) => ({ default: m.TslPage })));
const ScPage = lazy(() => import('./pages/ScPage').then((m) => ({ default: m.ScPage })));
const MathPage = lazy(() => import('./pages/MathPage').then((m) => ({ default: m.MathPage })));

function Loading() {
  return (
    <div
      style={{
        minHeight: '70vh',
        display: 'grid',
        placeItems: 'center',
        fontFamily: 'var(--font-mono)',
        fontSize: '0.7rem',
        letterSpacing: '0.12em',
        color: 'var(--text-3)',
      }}
    >
      LOADING · 展品就位中
    </div>
  );
}

export function App() {
  const { path, navigate } = useRoute();

  let page: React.ReactNode;
  if (path === '/') page = <Home navigate={navigate} />;
  else if (path.startsWith('/palette')) page = <PalettePage path={path} navigate={navigate} />;
  else if (path.startsWith('/three')) page = <ThreePage />;
  else if (path.startsWith('/anime')) page = <AnimePage />;
  else if (path.startsWith('/tween')) page = <TweenPage />;
  else if (path.startsWith('/ammo')) page = <AmmoPage />;
  else if (path.startsWith('/tsl')) page = <TslPage />;
  else if (path.startsWith('/sc')) page = <ScPage />;
  else if (path.startsWith('/math')) page = <MathPage />;
  else page = <Home navigate={navigate} />;

  return (
    <>
      <Header path={path} navigate={navigate} />
      <div key={path} className="route-fade">
        <Suspense fallback={<Loading />}>{page}</Suspense>
      </div>
    </>
  );
}