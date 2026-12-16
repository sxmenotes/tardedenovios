import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { PortalLayout } from '@/features/portal/PortalLayout';
import { HomePage } from '@/features/portal/HomePage';
import { TicketBundlePage } from '@/features/portal/TicketBundlePage';
import { RecoverPage } from '@/features/portal/RecoverPage';

const AdminDashboard = lazy(() =>
  import('@/features/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard })),
);

export function App() {
  return (
    <Routes>
      <Route element={<PortalLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/entrada/:token" element={<TicketBundlePage />} />
        <Route path="/recuperar" element={<RecoverPage />} />
      </Route>
      <Route
        path="/admin/*"
        element={
          <Suspense
            fallback={
              <div className="flex min-h-screen items-center justify-center bg-[#f5f7f2] text-sm text-[#657264]">
                Cargando intranet…
              </div>
            }
          >
            <AdminDashboard />
          </Suspense>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
