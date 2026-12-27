import { RefreshCw, Wifi, WifiOff } from 'lucide-react';
import type { ConnectionStatus } from '../types/game';

interface ReconnectBannerProps {
  status: ConnectionStatus;
  onRetry: () => void;
}

export function ReconnectBanner({ status, onRetry }: ReconnectBannerProps) {
  if (status === 'connected') return null;

  const isOffline = status === 'offline';

  return (
    <div
      className="fixed left-1/2 top-3 z-[60] w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2"
      role="status"
      aria-live="polite"
    >
      <div
        className={[
          'flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 shadow-2xl backdrop-blur-md',
          isOffline
            ? 'border-red-400/60 bg-red-950/92 text-red-100'
            : 'border-amber-400/60 bg-[#2A150E]/92 text-amber-100',
        ].join(' ')}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={[
              'flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl',
              isOffline ? 'bg-red-500/25 text-red-300' : 'bg-amber-400/20 text-amber-300',
            ].join(' ')}
          >
            {isOffline ? (
              <WifiOff className="h-5 w-5" />
            ) : (
              <RefreshCw className="h-5 w-5 animate-spin" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold leading-tight">
              {isOffline ? 'Interval! Internet Lost' : 'Reconnecting to the Theatre...'}
            </p>
            <p className="mt-0.5 text-[11px] opacity-80 truncate">
              {isOffline
                ? 'Your seat & hand are safely saved.'
                : 'Syncing latest table state & cards.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="flex-shrink-0 rounded-xl border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/20"
        >
          Retry
        </button>
      </div>
    </div>
  );
}

export function ConnectionPill({ status }: { status: ConnectionStatus }) {
  if (status === 'connected') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
        <Wifi className="h-3 w-3" />
        <span className="hidden sm:inline">Live</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-200 animate-pulse">
      {status === 'offline' ? <WifiOff className="h-3 w-3" /> : <RefreshCw className="h-3 w-3 animate-spin" />}
      <span>{status === 'offline' ? 'Offline' : 'Syncing'}</span>
    </span>
  );
}
