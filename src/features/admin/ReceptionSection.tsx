import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  QrCode,
  RotateCcw,
  Search,
  Smartphone,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import type { AdminEvent, CheckInConfirmation, ReceptionLookupResult } from '@/types/domain';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';

interface ReceptionSectionProps {
  event: AdminEvent | undefined;
}

type PanelState =
  | { kind: 'ready' }
  | { kind: 'loading'; message: string }
  | { kind: 'preview'; ticket: ReceptionLookupResult }
  | { kind: 'already_used'; ticket: ReceptionLookupResult }
  | { kind: 'cancelled'; ticket: ReceptionLookupResult }
  | { kind: 'success'; result: CheckInConfirmation; quantity: number }
  | { kind: 'error'; title: string; message: string };

function isAndroidOrIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /Android|iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export function ReceptionSection({ event }: ReceptionSectionProps) {
  const queryClient = useQueryClient();
  const [isMobileDevice] = useState(() => isAndroidOrIosDevice());
  const [query, setQuery] = useState('');
  const [panel, setPanel] = useState<PanelState>({ kind: 'ready' });
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraPaused, setCameraPaused] = useState(false);
  const [cameraStatus, setCameraStatus] = useState(
    'Usa únicamente la cámara trasera de tu dispositivo Android o iOS para leer el código QR.',
  );
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const busyRef = useRef(false);
  const modalOpenRef = useRef(false);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });

  modalOpenRef.current = panel.kind !== 'ready';

  const pauseScanner = () => {
    const instance = scannerRef.current;
    if (!instance) return;
    try {
      instance.pause(true);
      setCameraPaused(true);
    } catch {
      // Ignore if already paused or stopped
    }
  };

  const resumeScanner = () => {
    const instance = scannerRef.current;
    if (!instance) return;
    try {
      instance.resume();
      setCameraPaused(false);
      setCameraStatus('Cámara trasera activa · apunta al código QR de la entrada.');
    } catch {
      // If resume fails on any browser, user can tap Activar cámara trasera
    }
  };

  const stopCamera = async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    setCameraActive(false);
    setCameraPaused(false);
    if (!instance) return;
    try {
      if (instance.isScanning) await instance.stop();
    } catch {
      // ignore stop errors
    }
    try {
      instance.clear();
    } catch {
      // ignore clear errors
    }
  };

  const closePopupAndResume = () => {
    setPanel({ kind: 'ready' });
    setQuery('');
    busyRef.current = false;
    lastScanRef.current = { code: '', at: Date.now() };
    if (cameraActive) {
      resumeScanner();
    }
  };

  useEffect(() => {
    setPanel({ kind: 'ready' });
    setQuery('');
    return () => {
      void stopCamera();
    };
  }, [event?.id]);

  const handleLookup = async (rawCode: string, fromCamera = false) => {
    if (!event) return;
    const code = rawCode.trim();
    if (!code || busyRef.current) return;
    if (fromCamera && modalOpenRef.current) return;

    const now = Date.now();
    if (fromCamera && lastScanRef.current.code === code && now - lastScanRef.current.at < 2500) {
      return;
    }
    lastScanRef.current = { code, at: now };

    // Immediately stop scanning while validating and waiting for operator confirmation
    if (fromCamera) {
      pauseScanner();
      setCameraStatus('QR detectado · escáner pausado hasta confirmar o cerrar.');
    }

    busyRef.current = true;
    setPanel({ kind: 'loading', message: 'Verificando entrada en servidor…' });

    try {
      const ticket = await api.lookupForCheckIn(event.id, code);
      if (ticket.status === 'cancelled') {
        setPanel({ kind: 'cancelled', ticket });
        navigator.vibrate?.([80, 50, 80]);
      } else if (ticket.admitted >= ticket.partySize) {
        setPanel({ kind: 'already_used', ticket });
        navigator.vibrate?.([80, 50, 80]);
      } else {
        setPanel({ kind: 'preview', ticket });
        navigator.vibrate?.(40);
      }
    } catch (err) {
      setPanel({
        kind: 'error',
        title: 'QR inválido',
        message: err instanceof Error ? err.message : 'No corresponde a una entrada de esta edición.',
      });
      navigator.vibrate?.([100, 60, 100]);
    } finally {
      busyRef.current = false;
    }
  };

  const handleConfirmCheckIn = async (ticket: ReceptionLookupResult, quantity: number) => {
    if (!event || busyRef.current) return;
    busyRef.current = true;
    setPanel({ kind: 'loading', message: 'Registrando ingreso…' });

    try {
      const result = await api.performCheckIn(event.id, ticket.id, quantity, ticket.admitted);
      setPanel({ kind: 'success', result, quantity });
      navigator.vibrate?.(60);
      toast.success(`Ingreso confirmado: ${result.names} (+${quantity})`);
      void queryClient.invalidateQueries({ queryKey: ['admin-events'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-registrations', event.id] });
    } catch (err) {
      setPanel({
        kind: 'error',
        title: 'No se pudo confirmar',
        message: err instanceof Error ? err.message : 'Vuelve a consultar la entrada.',
      });
    } finally {
      busyRef.current = false;
    }
  };

  const startCamera = async () => {
    if (!event) return;
    if (!isMobileDevice) {
      setCameraStatus(
        'El escáner con cámara debe abrirse obligatoriamente desde un dispositivo Android o iOS.',
      );
      return;
    }
    if (!window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
      setCameraStatus('La cámara requiere conexión segura HTTPS.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraStatus(
        'Este navegador no permite abrir la cámara. Prueba con Safari, Chrome o Mozilla Firefox actualizados.',
      );
      return;
    }

    await stopCamera();
    setCameraStatus('Solicitando permiso de cámara trasera…');

    try {
      // 1. Trigger native browser permission prompt directly on user gesture
      let probeStream: MediaStream;
      try {
        probeStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { exact: 'environment' } },
          audio: false,
        });
      } catch (firstErr) {
        const errName = firstErr instanceof Error ? firstErr.name : '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          throw firstErr;
        }
        probeStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
      }

      const track = probeStream.getVideoTracks()[0];
      const grantedDeviceId = track?.getSettings?.().deviceId;
      probeStream.getTracks().forEach((t) => t.stop());

      // 2. Make the #tdn-qr-reader container visible BEFORE calling scanner.start()
      setCameraActive(true);
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );

      const scanner = new Html5Qrcode('tdn-qr-reader', {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        useBarCodeDetectorIfSupported: true,
        verbose: false,
      });
      scannerRef.current = scanner;

      const scanConfig = {
        fps: 15,
        qrbox: (w: number, h: number) => {
          const size = Math.max(160, Math.floor(Math.min(w, h, 360) * 0.74));
          return { width: size, height: size };
        },
      };

      const onDecoded = (decodedText: string) => {
        void handleLookup(decodedText, true);
      };

      let cameraTarget: string | { facingMode: string } = { facingMode: 'environment' };
      try {
        const cameras = await Html5Qrcode.getCameras();
        const rear = cameras.find((cam) =>
          /back|rear|environment|trasera|externa/i.test(cam.label),
        );
        if (rear) {
          cameraTarget = rear.id;
        } else if (grantedDeviceId) {
          const granted = cameras.find((cam) => cam.id === grantedDeviceId);
          if (granted && !/front|user|frontal/i.test(granted.label)) {
            cameraTarget = granted.id;
          }
        }
      } catch {
        // Keep facingMode: 'environment'
      }

      await scanner.start(cameraTarget, scanConfig, onDecoded, () => {});

      const video = document.querySelector('#tdn-qr-reader video');
      if (video instanceof HTMLVideoElement) {
        video.setAttribute('playsinline', 'true');
        video.muted = true;
      }

      setCameraPaused(false);
      setCameraStatus('Cámara trasera activa · apunta al código QR de la entrada.');
    } catch (err) {
      await stopCamera();
      const name = err instanceof Error ? err.name : '';
      if (/NotAllowed|Permission/i.test(name)) {
        setCameraStatus(
          'Permiso de cámara denegado. Habilita el permiso de cámara en la barra de direcciones o ajustes de Safari/Chrome y recarga.',
        );
      } else if (/NotFound|DevicesNotFound/i.test(name)) {
        setCameraStatus(
          'No se detectó una cámara trasera disponible en este dispositivo. Usa la búsqueda manual.',
        );
      } else if (/NotReadable|TrackStart/i.test(name)) {
        setCameraStatus(
          'La cámara está siendo usada por otra aplicación. Ciérrala e intenta nuevamente.',
        );
      } else {
        setCameraStatus(
          'No pudimos iniciar la cámara trasera. Verifica que estés en HTTPS y prueba en Safari, Chrome o Firefox.',
        );
      }
    }
  };

  if (!event) {
    return (
      <div className="rounded-2xl border border-[#dfe5d9] bg-white p-10 text-center text-sm text-[#657264]">
        Selecciona una Tarde de Novios para habilitar el control de acceso.
      </div>
    );
  }

  // Color theme for popup modal:
  // - GREEN: valid ticket ready to admit ('preview') OR confirmed check-in ('success')
  // - YELLOW: already scanned / all people already admitted ('already_used')
  // - RED: invalid QR ('error') OR cancelled ticket ('cancelled')
  const popupTone: 'green' | 'yellow' | 'red' | 'neutral' =
    panel.kind === 'preview' || panel.kind === 'success'
      ? 'green'
      : panel.kind === 'already_used'
        ? 'yellow'
        : panel.kind === 'error' || panel.kind === 'cancelled'
          ? 'red'
          : 'neutral';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8b7358]">
            Control de acceso en puerta
          </p>
          <h1 className="mt-1 font-editorial text-3xl font-medium text-[#263b2e]">
            Recepción · {event.name}
          </h1>
          <p className="mt-1 text-sm text-[#657264]">
            Han ingresado <strong>{event.admittedPeople}</strong> de{' '}
            <strong>{event.reservedPeople}</strong> personas inscritas.
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Left: Rear Camera + Manual Lookup */}
        <div className="space-y-5 rounded-3xl border border-[#dfe5d9] bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-sans text-base font-semibold text-[#263b2e]">Escáner QR</h2>
            {isMobileDevice &&
              (!cameraActive ? (
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="inline-flex items-center gap-2 rounded-full bg-[#36563e] px-4 py-2 text-xs font-semibold text-white hover:bg-[#263b2e]"
                >
                  <Camera className="h-4 w-4" />
                  Activar cámara trasera
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void stopCamera()}
                  className="inline-flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                >
                  <CameraOff className="h-4 w-4" />
                  Detener cámara
                </button>
              ))}
          </div>

          {!isMobileDevice ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/85 p-4 text-xs leading-relaxed text-amber-950">
              <div className="flex items-start gap-2.5">
                <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div>
                  <p className="font-semibold">
                    Escáner de cámara exclusivo para dispositivos móviles
                  </p>
                  <p className="mt-1">
                    Para escanear códigos QR con la cámara, debes abrir obligatoriamente esta misma
                    página web desde un dispositivo <strong>Android o iOS</strong> usando{' '}
                    <strong>Safari, Chrome, Mozilla Firefox</strong> o cualquier navegador móvil (se
                    utilizará únicamente la <strong>cámara trasera</strong>). En computador puedes
                    consultar entradas usando la búsqueda manual por código o correo.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#657264]">{cameraStatus}</p>
          )}

          <div
            className={cn(
              'overflow-hidden rounded-2xl bg-[#18251d]',
              cameraActive ? 'min-h-[260px]' : 'hidden',
            )}
          >
            <div id="tdn-qr-reader" className="w-full" />
          </div>

          <div className="border-t border-[#ebefe6] pt-5">
            <h3 className="font-sans text-xs font-semibold uppercase tracking-wider text-[#5c685c]">
              Búsqueda manual por código o correo
            </h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleLookup(query, false);
              }}
              className="mt-2.5 flex gap-2"
            >
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ej. K7M2-TDNT-001 o correo@ejemplo.cl"
                autoComplete="off"
                className="flex-1 rounded-xl border border-[#cfd8ca] px-4 py-3 text-sm outline-none focus:border-[#36563e]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#263b2e] px-4 py-3 text-sm font-semibold text-white hover:bg-[#36563e]"
              >
                <Search className="h-4 w-4" />
                Buscar
              </button>
            </form>
          </div>
        </div>

        {/* Right: Idle Status Card + Traffic Light Legend */}
        <div className="flex flex-col justify-between rounded-3xl border border-[#dfe5d9] bg-[#f7f9f4] p-7 text-[#263b2e]">
          <div className="my-auto py-8 text-center">
            <QrCode className="mx-auto h-12 w-12 text-[#8b9a84]" />
            <h2 className="mt-4 font-editorial text-2xl text-[#263b2e]">
              {cameraPaused ? 'Escáner pausado' : 'Listo para la próxima entrada'}
            </h2>
            <p className="mt-2 text-sm text-[#657264]">
              Al leer un código QR o buscar una entrada, el resultado aparecerá en una ventana
              emergente y el escáner se pausará automáticamente hasta confirmar.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 border-t border-[#e1e7dc] pt-4 text-center text-[11px] font-semibold">
            <span className="rounded-lg bg-emerald-100 px-2 py-1.5 text-emerald-900">
              Verde · Válida
            </span>
            <span className="rounded-lg bg-amber-100 px-2 py-1.5 text-amber-900">
              Amarillo · Ya leída
            </span>
            <span className="rounded-lg bg-rose-100 px-2 py-1.5 text-rose-900">
              Rojo · Inválida
            </span>
          </div>
        </div>
      </div>

      {/* Pop-up Modal for QR / Lookup Validation */}
      {panel.kind !== 'ready' && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d1610]/70 p-4 backdrop-blur-xs"
        >
          <div
            className={cn(
              'relative w-full max-w-md rounded-3xl border-4 p-6 shadow-2xl sm:p-7',
              popupTone === 'green'
                ? 'border-emerald-500 bg-emerald-50 text-emerald-950'
                : popupTone === 'yellow'
                  ? 'border-amber-500 bg-amber-50 text-amber-950'
                  : popupTone === 'red'
                    ? 'border-rose-500 bg-rose-50 text-rose-950'
                    : 'border-[#d6ddd0] bg-white text-[#263b2e]',
            )}
          >
            {panel.kind !== 'loading' && (
              <button
                type="button"
                onClick={closePopupAndResume}
                aria-label="Cerrar ventana"
                className="absolute top-4 right-4 rounded-full bg-white/70 p-2 text-current transition hover:bg-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}

            {panel.kind === 'loading' && (
              <div className="py-10 text-center">
                <p className="text-lg font-semibold">{panel.message}</p>
              </div>
            )}

            {/* GREEN: Valid ticket ready for admission */}
            {panel.kind === 'preview' && (
              <div className="space-y-5">
                <div className="flex items-center gap-3 pr-8">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                    <UserCheck className="h-6 w-6" />
                  </span>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                      {panel.ticket.admitted > 0
                        ? 'Entrada válida · Ingreso parcial'
                        : 'Entrada válida'}
                    </p>
                    <h2 className="font-editorial text-2xl font-medium leading-tight sm:text-3xl">
                      {panel.ticket.names}
                    </h2>
                  </div>
                </div>

                <div className="rounded-2xl border border-emerald-300 bg-white/85 p-4 text-sm">
                  <p className="font-mono text-base font-bold">{panel.ticket.ticketCode}</p>
                  <p className="mt-1">
                    Han ingresado <strong>{panel.ticket.admitted}</strong> de{' '}
                    <strong>{panel.ticket.partySize}</strong> personas.
                  </p>
                </div>

                <div className="grid gap-2.5">
                  {(() => {
                    const remaining = panel.ticket.partySize - panel.ticket.admitted;
                    return (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleConfirmCheckIn(panel.ticket, remaining)}
                          className="w-full rounded-2xl bg-emerald-700 px-5 py-4 text-base font-semibold text-white shadow-sm transition hover:bg-emerald-800"
                        >
                          Aceptar ingreso ({remaining}{' '}
                          {remaining === 1 ? 'persona' : 'personas'})
                        </button>
                        {remaining === 2 && (
                          <button
                            type="button"
                            onClick={() => void handleConfirmCheckIn(panel.ticket, 1)}
                            className="w-full rounded-2xl border border-emerald-400 bg-white/85 px-5 py-3 text-sm font-semibold text-emerald-950 transition hover:bg-white"
                          >
                            Ingresar solo 1 persona (llegaron por separado)
                          </button>
                        )}
                      </>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={closePopupAndResume}
                    className="w-full rounded-2xl px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-emerald-900/80 transition hover:bg-white/60"
                  >
                    Cancelar y seguir escaneando
                  </button>
                </div>
              </div>
            )}

            {/* GREEN: Confirmed admission */}
            {panel.kind === 'success' && (
              <div className="space-y-5">
                <div className="flex items-center gap-3 pr-8">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                    <CheckCircle2 className="h-7 w-7" />
                  </span>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                      Ingreso confirmado
                    </p>
                    <h2 className="font-editorial text-2xl font-medium sm:text-3xl">
                      {panel.result.names}
                    </h2>
                  </div>
                </div>
                <p className="rounded-2xl border border-emerald-300 bg-white/85 p-4 text-sm">
                  Se registró el ingreso de <strong>{panel.quantity}</strong>{' '}
                  {panel.quantity === 1 ? 'persona' : 'personas'}. Quedan{' '}
                  <strong>{panel.result.remaining}</strong> pendientes (
                  <code className="font-mono font-bold">{panel.result.ticketCode}</code>).
                </p>
                <button
                  type="button"
                  onClick={closePopupAndResume}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-5 py-4 text-base font-semibold text-white transition hover:bg-emerald-800"
                >
                  <RotateCcw className="h-4 w-4" />
                  Escanear siguiente entrada
                </button>
              </div>
            )}

            {/* YELLOW: Already read / all attendees already admitted */}
            {panel.kind === 'already_used' && (
              <div className="space-y-5">
                <div className="flex items-center gap-3 pr-8">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-amber-500 text-white">
                    <AlertTriangle className="h-7 w-7" />
                  </span>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
                      Entrada ya utilizada
                    </p>
                    <h2 className="font-editorial text-2xl font-medium sm:text-3xl">
                      {panel.ticket.names}
                    </h2>
                  </div>
                </div>
                <div className="rounded-2xl border border-amber-300 bg-white/85 p-4 text-sm">
                  <p className="font-mono font-bold">{panel.ticket.ticketCode}</p>
                  <p className="mt-1">
                    Esta entrada ya completó el ingreso de sus{' '}
                    <strong>{panel.ticket.partySize}</strong> personas. No se registró un nuevo
                    acceso.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closePopupAndResume}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-600 px-5 py-4 text-base font-semibold text-white transition hover:bg-amber-700"
                >
                  <RotateCcw className="h-4 w-4" />
                  Cerrar y seguir escaneando
                </button>
              </div>
            )}

            {/* RED: Cancelled or Invalid QR */}
            {panel.kind === 'cancelled' && (
              <div className="space-y-5">
                <div className="flex items-center gap-3 pr-8">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-rose-600 text-white">
                    <XCircle className="h-7 w-7" />
                  </span>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-rose-800">
                      Entrada cancelada
                    </p>
                    <h2 className="font-editorial text-2xl font-medium sm:text-3xl">
                      {panel.ticket.names}
                    </h2>
                  </div>
                </div>
                <p className="rounded-2xl border border-rose-300 bg-white/85 p-4 text-sm">
                  Esta inscripción fue cancelada y no autoriza el ingreso. Consulta con coordinación.
                </p>
                <button
                  type="button"
                  onClick={closePopupAndResume}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-rose-700 px-5 py-4 text-base font-semibold text-white transition hover:bg-rose-800"
                >
                  <RotateCcw className="h-4 w-4" />
                  Cerrar y seguir escaneando
                </button>
              </div>
            )}

            {panel.kind === 'error' && (
              <div className="space-y-5">
                <div className="flex items-center gap-3 pr-8">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-rose-600 text-white">
                    <XCircle className="h-7 w-7" />
                  </span>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-rose-800">
                      Código no válido
                    </p>
                    <h2 className="font-editorial text-2xl font-medium sm:text-3xl">
                      {panel.title}
                    </h2>
                  </div>
                </div>
                <p className="rounded-2xl border border-rose-300 bg-white/85 p-4 text-sm">
                  {panel.message}
                </p>
                <button
                  type="button"
                  onClick={closePopupAndResume}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-rose-700 px-5 py-4 text-base font-semibold text-white transition hover:bg-rose-800"
                >
                  <RotateCcw className="h-4 w-4" />
                  Cerrar y seguir escaneando
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
