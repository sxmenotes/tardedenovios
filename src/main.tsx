import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { App } from '@/App';
import '@/index.css';

// Automatic Cache Buster: if a new deployment is live in production, refresh cleanly
if (import.meta.env.PROD) {
  let checking = false;
  const checkVersion = async () => {
    if (checking || document.hidden) return;
    checking = true;
    try {
      const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { buildId?: string };
      if (data.buildId && data.buildId !== __APP_BUILD_ID__) {
        window.location.reload();
      }
    } catch {
      // Ignore offline/network errors
    } finally {
      checking = false;
    }
  };

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void checkVersion();
  });
  window.setInterval(() => void checkVersion(), 120_000);
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: 1,
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
        <Toaster position="top-right" richColors closeButton />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
