import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, KeyRound, ShieldCheck, Sparkles, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { OrganizerLogos } from '@/components/BrandLogo';
import { api } from '@/lib/api';
import { demoStore } from '@/lib/demo-store';
import type { StaffRole } from '@/types/domain';

interface AdminAuthViewProps {
  signedInWithoutProfile?: { email: string | null } | null;
  onAuthenticated: () => void;
}

export function AdminAuthView({
  signedInWithoutProfile,
  onAuthenticated,
}: AdminAuthViewProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'signup') {
        await api.signUpAdmin(email, password);
        toast.success('Cuenta creada. Si tu proyecto requiere confirmar correo, revísalo o inicia sesión.');
        setMode('login');
      } else {
        await api.signIn(email, password);
        onAuthenticated();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos iniciar sesión.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    if (!email.trim()) {
      setError('Ingresa tu correo electrónico primero para recuperar la contraseña.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await api.resetPassword(email.trim());
      toast.success('Te enviamos un enlace para restablecer tu contraseña.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar el correo.');
    } finally {
      setLoading(false);
    }
  };

  const handleBootstrap = async () => {
    setLoading(true);
    setError(null);
    try {
      await api.bootstrapFirstAdmin(fullName || 'Administrador');
      toast.success('¡Perfil de administrador inicial activado!');
      onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo activar el perfil.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoEnter = (role: StaffRole) => {
    demoStore.signInDemo(role);
    toast.success(`Ingresaste en modo demo como ${role}.`);
    onAuthenticated();
  };

  return (
    <div className="portal-backdrop flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#36563e] hover:text-[#263b2e]"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver al portal público
          </Link>
        </div>

        <div className="rounded-3xl border border-[#e2dac9] bg-[#fffdf8] p-7 shadow-lg sm:p-9">
          <div className="flex items-center gap-3.5">
            <OrganizerLogos size="sm" variant="black" />
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#8b7358]">
                Intranet privada
              </p>
              <h1 className="font-editorial text-2xl font-medium text-[#263b2e]">
                Tardes de Novios
              </h1>
            </div>
          </div>

          {signedInWithoutProfile ? (
            <div className="mt-6 space-y-4">
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                <p className="font-semibold">Cuenta autenticada sin perfil asignado</p>
                <p className="mt-1 text-xs leading-relaxed">
                  Iniciaste sesión como <strong>{signedInWithoutProfile.email}</strong>. Si eres el
                  primer administrador de este nuevo proyecto Supabase, activa tu acceso ahora:
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5b4e]">
                  Tu nombre completo
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ej. Samuel Valenzuela"
                  className="mt-1.5 w-full rounded-xl border border-[#cfd8ca] bg-white px-4 py-3 text-sm outline-none focus:border-[#36563e]"
                />
              </div>
              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900">
                  {error}
                </div>
              )}
              <button
                type="button"
                disabled={loading}
                onClick={handleBootstrap}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#36563e] px-5 py-3 text-sm font-semibold text-white hover:bg-[#263b2e] disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" />
                {loading ? 'Activando…' : 'Activar como primer Administrador'}
              </button>
              <button
                type="button"
                onClick={() => void api.signOut().then(onAuthenticated)}
                className="w-full rounded-full border border-[#d7cebd] px-5 py-2.5 text-xs font-medium text-[#5c685c] hover:bg-stone-50"
              >
                Cerrar sesión
              </button>
            </div>
          ) : api.isDemoMode ? (
            <div className="mt-6 space-y-4">
              <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs leading-relaxed text-amber-950">
                <p className="flex items-center gap-1.5 font-semibold">
                  <Sparkles className="h-4 w-4 text-amber-700" />
                  Modo demostración local
                </p>
                <p className="mt-1">
                  Todavía no has conectado tus variables de Supabase en <code>.env.local</code>.
                  Puedes explorar la intranet completa ingresando con cualquiera de los roles:
                </p>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => handleDemoEnter('admin')}
                  className="flex w-full items-center justify-between rounded-2xl bg-[#263b2e] px-5 py-3.5 text-left text-white transition hover:bg-[#36563e]"
                >
                  <div>
                    <p className="text-sm font-semibold">Entrar como Administrador</p>
                    <p className="text-xs text-[#cfd8ca]">
                      Eventos, inscritos, recepción QR, gráficos, equipo y auditoría
                    </p>
                  </div>
                  <ShieldCheck className="h-5 w-5 text-[#f0dba6]" />
                </button>

                <button
                  type="button"
                  onClick={() => handleDemoEnter('coordinator')}
                  className="flex w-full items-center justify-between rounded-2xl border border-[#d8cfbe] bg-white px-5 py-3 text-left text-[#263b2e] transition hover:bg-[#edf1e8]"
                >
                  <div>
                    <p className="text-sm font-semibold">Entrar como Coordinación</p>
                    <p className="text-xs text-[#657264]">
                      Inscripciones, exportación CSV, gráficos y recepción
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleDemoEnter('reception')}
                  className="flex w-full items-center justify-between rounded-2xl border border-[#d8cfbe] bg-white px-5 py-3 text-left text-[#263b2e] transition hover:bg-[#edf1e8]"
                >
                  <div>
                    <p className="text-sm font-semibold">Entrar como Recepción</p>
                    <p className="text-xs text-[#657264]">
                      Solo escáner QR y control de acceso en puerta
                    </p>
                  </div>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5b4e]">
                  Correo electrónico
                </label>
                <input
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@tardesdenovios.cl"
                  className="mt-1.5 w-full rounded-xl border border-[#cfd8ca] bg-white px-4 py-3 text-sm outline-none focus:border-[#36563e] focus:ring-2 focus:ring-[#36563e]/15"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5b4e]">
                  Contraseña
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#cfd8ca] bg-white px-4 py-3 text-sm outline-none focus:border-[#36563e] focus:ring-2 focus:ring-[#36563e]/15"
                />
              </div>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-900">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#36563e] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#263b2e] disabled:opacity-60"
              >
                {mode === 'login' ? <KeyRound className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                {loading
                  ? 'Procesando…'
                  : mode === 'login'
                    ? 'Ingresar a la intranet'
                    : 'Crear cuenta inicial'}
              </button>

              <div className="flex items-center justify-between pt-1 text-xs">
                <button
                  type="button"
                  onClick={handleReset}
                  className="font-medium text-[#36563e] underline underline-offset-2 hover:text-[#263b2e]"
                >
                  Recuperar contraseña
                </button>
                <button
                  type="button"
                  onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}
                  className="text-[#657264] underline underline-offset-2 hover:text-[#263b2e]"
                >
                  {mode === 'login' ? 'Primer acceso (crear cuenta)' : 'Ya tengo cuenta'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
