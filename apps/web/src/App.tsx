import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Toaster } from './components/ui';
import { useSettings } from './store/settings';
import { Home } from './pages/Home';

const Studio3D = lazy(() => import('./pages/Studio3D'));
const Studio2D = lazy(() => import('./pages/Studio2D'));
const Workshop = lazy(() => import('./pages/Workshop'));
const WorkPage = lazy(() => import('./pages/WorkPage'));
const MyWorks = lazy(() => import('./pages/MyWorks'));
const Advent = lazy(() => import('./pages/Advent'));
const Settings = lazy(() => import('./pages/SettingsPage'));
const WishHome = lazy(() => import('./letters/WishHome'));
const WishTree = lazy(() => import('./letters/WishTree'));
const Legal = lazy(() => import('./pages/Legal'));

function Loading() {
  return (
    <div className="grid h-full place-items-center bg-night text-paper">
      <div className="flex items-center gap-3 font-display text-xl" role="status">
        <svg width="28" height="28" viewBox="0 0 24 24" className="animate-spin" aria-hidden>
          <circle cx="12" cy="12" r="9" fill="none" stroke="#d9a441" strokeWidth="3" strokeDasharray="40 20" />
        </svg>
        Christmas Wonderland
      </div>
    </div>
  );
}

export function App() {
  const locale = useSettings((s) => s.locale);
  useEffect(() => {
    document.documentElement.lang = locale === 'zh-TW' ? 'zh-Hant' : locale;
  }, [locale]);
  return (
    <BrowserRouter>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/studio/3d" element={<Studio3D />} />
          <Route path="/studio/3d/:localId" element={<Studio3D />} />
          <Route path="/studio/2d" element={<Studio2D />} />
          <Route path="/studio/2d/:localId" element={<Studio2D />} />
          <Route path="/workshop" element={<Workshop />} />
          <Route path="/tree" element={<WishHome />} />
          <Route path="/t/:id" element={<WishTree />} />
          <Route path="/w/:id" element={<WorkPage />} />
          <Route path="/works" element={<MyWorks />} />
          <Route path="/advent" element={<Advent />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/terms" element={<Legal kind="terms" />} />
          <Route path="/privacy" element={<Legal kind="privacy" />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </Suspense>
      <Toaster />
    </BrowserRouter>
  );
}
