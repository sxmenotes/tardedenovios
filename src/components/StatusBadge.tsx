import { cn } from '@/lib/cn';
import {
  CHECKIN_STATE_LABELS,
  EVENT_STATUS_LABELS,
} from '@/lib/dates';
import type { CheckInState, ComputedEventState } from '@/types/domain';

export function EventStatusBadge({
  state,
  className,
}: {
  state: ComputedEventState;
  className?: string;
}) {
  const styles: Record<ComputedEventState, string> = {
    open: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    scheduled: 'bg-amber-50 text-amber-900 border-amber-200',
    paused: 'bg-amber-50 text-amber-950 border-amber-300',
    full: 'bg-rose-50 text-rose-900 border-rose-200',
    closed: 'bg-stone-100 text-stone-700 border-stone-200',
    draft: 'bg-slate-100 text-slate-700 border-slate-200',
    archived: 'bg-zinc-100 text-zinc-600 border-zinc-200',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold tracking-wide',
        styles[state],
        className,
      )}
    >
      <span
        className={cn('h-1.5 w-1.5 rounded-full', {
          'bg-emerald-600 animate-pulse': state === 'open',
          'bg-amber-500': state === 'scheduled' || state === 'paused',
          'bg-rose-500': state === 'full',
          'bg-stone-400': state === 'closed' || state === 'draft' || state === 'archived',
        })}
      />
      {EVENT_STATUS_LABELS[state]}
    </span>
  );
}

export function CheckInStatusBadge({
  state,
  className,
}: {
  state: CheckInState;
  className?: string;
}) {
  const styles: Record<CheckInState, string> = {
    pending: 'bg-stone-100 text-stone-700 border-stone-200',
    partial: 'bg-amber-50 text-amber-900 border-amber-200',
    complete: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    cancelled: 'bg-rose-50 text-rose-800 border-rose-200',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium',
        styles[state],
        className,
      )}
    >
      {CHECKIN_STATE_LABELS[state]}
    </span>
  );
}
