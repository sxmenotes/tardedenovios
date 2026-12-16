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
  const [cameraStatus, setCameraStatus] = useState(
    'Usa únicamente la cámara trasera de tu dispositivo Android o iOS para leer el código QR.',
  );
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const busyRef = useRef(false);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });

  const stopCamera = async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    setCameraActive(false);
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

    const now = Date.now();
    if (fromCamera && lastScanRef.current.code === code && now - lastScanRef.current.at < 3500) {
      return;
    }
    lastScanRef.current = { code, at: now };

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
      }
    } catch (err) {
      setPanel({
        kind: 'error',
        title: 'Entrada no válida',
        message: err instanceof Error ? err.message : 'No corresponde a esta edición.',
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
      // 1. Trigger native browser permission prompt directly on user gesture (Safari iOS / Chrome / Firefox)
      let probeStream: MediaStream;
      try {
        probeStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { exact: 'environment' } },
          audio: false,
        });
      } catch (firstErr) {
        const errName = firstErr instanceof Error ? firstErr.name : '';
        // If user explicitly denied permission or camera is blocked, don't retry
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          throw firstErr;
        }
        // Fallback when 'exact' is not supported on some Android/iOS browsers
        probeStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
      }

      // Inspect granted track and stop probe stream so Html5Qrcode can take ownership cleanly
      const track = probeStream.getVideoTracks()[0];
      const grantedDeviceId = track?.getSettings?.().deviceId;
      probeStream.getTracks().forEach((t) => t.stop());

      // 2. Make the #tdn-qr-reader container visible BEFORE calling scanner.start()
      // (html5-qrcode fails if the container still has display: none / 0px width)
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

      // Pick explicit rear camera if multiple devices are exposed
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

      // Ensure iOS Safari / Chrome inline muted playback
      const video = document.querySelector('#tdn-qr-reader video');
      if (video instanceof HTMLVideoElement) {
        video.setAttribute('playsinline', 'true');
        video.muted = true;
      }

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
        {/* Left: Camera + Manual Lookup */}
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

        {/* Right: Traffic-Light Validation Result Panel */}
        <div
          className={cn(
            'flex flex-col justify-between rounded-3xl border-2 p-7 transition-colors',
            panel.kind === 'ready' || panel.kind === 'loading'
              ? 'border-[#d6ddd0] bg-[#f7f9f4] text-[#263b2e]'
              : panel.kind === 'preview'
                ? panel.ticket.admitted > 0
                  ? 'border-amber-400 bg-amber-50 text-amber-950'
                  : 'border-sky-400 bg-sky-50 text-sky-950'
                : panel.kind === 'success'
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-950'
                  : panel.kind === 'already_used'
                    ? 'border-amber-500 bg-amber-50 text-amber-950'
                    : 'border-rose-500 bg-rose-50 text-rose-950',
          )}
        >
          {panel.kind === 'ready' && (
            <div className="my-auto py-8 text-center">
              <QrCode className="mx-auto h-12 w-12 text-[#8b9a84]" />
              <h2 className="mt-4 font-editorial text-2xl text-[#263b2e]">
                Listo para la próxima entrada
              </h2>
              <p className="mt-2 text-sm text-[#657264]">
                Escanea un QR con la cámara o escribe el código del ticket / correo para validar el
                acceso en tiempo real.
              </p>
            </div>
          )}

          {panel.kind === 'loading' && (
            <div className="my-auto py-8 text-center">
              <p className="text-lg font-semibold">{panel.message}</p>
            </div>
          )}

          {panel.kind === 'preview' && (
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <UserCheck className="h-9 w-9 shrink-0" />
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider opacity-75">
                    {panel.ticket.admitted > 0 ? 'Ingreso parcial previo' : 'Entrada válida'}
                  </p>
                  <h2 className="font-editorial text-3xl font-medium">{panel.ticket.names}</h2>
                </div>
              </div>

              <div className="rounded-2xl bg-white/75 p-4 text-sm">
                <p className="font-mono font-bold">{panel.ticket.ticketCode}</p>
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
                        className="w-full rounded-2xl bg-[#263b2e] px-5 py-4 text-base font-semibold text-white shadow-sm hover:bg-[#36563e]"
                      >
                        Confirmar ingreso ({remaining}{' '}
                        {remaining === 1 ? 'persona' : 'personas'})
                      </button>
                      {remaining === 2 && (
                        <button
                          type="button"
                          onClick={() => void handleConfirmCheckIn(panel.ticket, 1)}
                          className="w-full rounded-2xl border border-current/25 bg-white/70 px-5 py-3 text-sm font-semibold hover:bg-white"
                        >
                          Ingresar solo 1 persona (llegaron por separado)
                        </button>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          )}

          {panel.kind === 'success' && (
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-10 w-10 shrink-0 text-emerald-600" />
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                    Ingreso confirmado
                  </p>
                  <h2 className="font-editorial text-3xl font-medium">{panel.result.names}</h2>
                </div>
              </div>
              <p className="text-sm">
                Se registró el ingreso de <strong>{panel.quantity}</strong>{' '}
                {panel.quantity === 1 ? 'persona' : 'personas'}. Quedan{' '}
                <strong>{panel.result.remaining}</strong> pendientes en esta entrada (
                <code>{panel.result.ticketCode}</code>).
              </p>
            </div>
          )}

          {panel.kind === 'already_used' && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <AlertTriangle className="h-10 w-10 shrink-0 text-amber-600" />
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider">Entrada ya utilizada</p>
                  <h2 className="font-editorial text-2xl font-medium">{panel.ticket.names}</h2>
                </div>
              </div>
              <p className="text-sm">
                Esta entrada (<code>{panel.ticket.ticketCode}</code>) ya completó el ingreso de sus{' '}
                {panel.ticket.partySize} personas. No se registró un nuevo acceso.
              </p>
            </div>
          )}

          {panel.kind === 'cancelled' && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <XCircle className="h-10 w-10 shrink-0 text-rose-600" />
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider">Entrada cancelada</p>
                  <h2 className="font-editorial text-2xl font-medium">{panel.ticket.names}</h2>
                </div>
              </div>
              <p className="text-sm">
                Esta inscripción fue cancelada y no autoriza ingreso. Consulta con coordinación.
              </p>
            </div>
          )}

          {panel.kind === 'error' && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <XCircle className="h-10 w-10 shrink-0 text-rose-600" />
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider">Revisión requerida</p>
                  <h2 className="font-editorial text-2xl font-medium">{panel.title}</h2>
                </div>
              </div>
              <p className="text-sm">{panel.message}</p>
            </div>
          )}

          {panel.kind !== 'ready' && panel.kind !== 'loading' && (
            <button
              type="button"
              onClick={() => {
                setPanel({ kind: 'ready' });
                setQuery('');
              }}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-current/25 bg-white/75 px-4 py-3 text-sm font-semibold hover:bg-white"
            >
              <RotateCcw className="h-4 w-4" />
              Leer siguiente entrada
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
