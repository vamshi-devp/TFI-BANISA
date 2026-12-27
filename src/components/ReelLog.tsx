import { Film, History, X } from 'lucide-react';
import type { MoveLogEntry } from '../types/game';

interface ReelLogProps {
  logs: MoveLogEntry[];
  open: boolean;
  onClose: () => void;
}

export function ReelLog({ logs, open, onClose }: ReelLogProps) {
  if (!open) return null;

  const reversed = [...logs].reverse();

  return (
    <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-sm flex-col border-l border-amber-400/25 bg-[#160A0E]/96 shadow-2xl backdrop-blur-xl">
      <div className="flex items-center justify-between border-b border-amber-400/20 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <History className="h-5 w-5 text-amber-300" />
          <h3 className="font-display text-2xl tracking-wide text-gold-foil leading-none">
            REEL HISTORY
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl p-2 text-amber-200/70 transition hover:bg-white/10 hover:text-white"
          aria-label="Close reel log"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto p-4">
        {reversed.length === 0 ? (
          <p className="py-10 text-center text-sm text-amber-100/50">
            No moves yet — roll the projector!
          </p>
        ) : (
          reversed.map((entry) => (
            <div
              key={entry.id}
              className={[
                'rounded-2xl border px-3.5 py-2.5 text-xs',
                entry.type === 'win'
                  ? 'border-amber-300/60 bg-amber-400/15 text-amber-100'
                  : entry.type === 'banisa'
                    ? 'border-rose-400/50 bg-rose-500/15 text-rose-100'
                    : entry.type === 'play'
                      ? 'border-amber-300/20 bg-white/[0.04] text-amber-50'
                      : 'border-white/10 bg-white/[0.02] text-amber-100/70',
              ].join(' ')}
            >
              <div className="flex items-start gap-2">
                {entry.type === 'play' && (
                  <Film className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-amber-300" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="leading-snug">{entry.message}</p>
                  {entry.movieTitle && (
                    <span className="mt-1 inline-block rounded bg-amber-400/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                      {entry.movieTitle} ({entry.movieYear})
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
