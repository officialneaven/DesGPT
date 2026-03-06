import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import MainLayout from './components/layout/MainLayout';
import BrochureGenerator from './pages/BrochureGenerator';

const TemplateBuilder = lazy(() => import('./builder/TemplateBuilder'));

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<MainLayout />}>
          <Route path="/" element={<Navigate to="/brochure" replace />} />
          <Route path="/brochure" element={<BrochureGenerator />} />
          <Route path="/builder" element={
            <Suspense fallback={<div className="flex-1 flex items-center justify-center text-slate-500">Loading Builder...</div>}>
              <TemplateBuilder />
            </Suspense>
          } />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
