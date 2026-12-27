import { Film, X, Sparkles } from 'lucide-react';
import { CARD_BY_ID } from '../data';
import type { MovieRecord } from '../types/game';
import { CinemaCard } from './CinemaCard';

interface MoviePickerModalProps {
  topCardId: string;
  playedCardId: string;
  movies: MovieRecord[];
  onPick: (movieId: string) => void;
  onCancel: () => void;
}

export function MoviePickerModal({
  topCardId,
  playedCardId,
  movies,
  onPick,
  onCancel,
}: MoviePickerModalProps) {
  const topCard = CARD_BY_ID[topCardId];
  const playedCard = CARD_BY_ID[playedCardId];
  if (!topCard || !playedCard) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Choose connecting Telugu movie"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-3xl border border-amber-400/45 bg-[#1B0C11] shadow-[0_30px_90px_rgba(0,0,0,0.85)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-amber-400/20 bg-gradient-to-r from-amber-500/15 via-rose-500/10 to-amber-500/15 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
              <Film className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-2xl tracking-wide text-gold-foil leading-none">
                CALL THE BLOCKBUSTER
              </h2>
              <p className="mt-0.5 text-xs text-amber-100/70">
                {movies.length} shared films — pick your favorite!
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl p-2 text-amber-200/70 transition hover:bg-white/10 hover:text-white"
            aria-label="Cancel move"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mini pairing preview */}
        <div className="flex items-center justify-center gap-3 bg-black/30 px-4 py-4">
          <CinemaCard card={topCard} size="xs" />
          <div className="flex flex-col items-center">
            <Sparkles className="h-5 w-5 text-amber-300" />
            <span className="mt-0.5 font-mono text-[9px] font-bold uppercase tracking-widest text-amber-200/75">
              LINK
            </span>
          </div>
          <CinemaCard card={playedCard} size="xs" />
        </div>

        {/* Movie ticket buttons */}
        <div className="max-h-72 space-y-2 overflow-y-auto px-4 pb-5 pt-2">
          {movies.map((movie, idx) => (
            <button
              key={movie.id}
              type="button"
              onClick={() => onPick(movie.id)}
              className="group flex w-full items-center justify-between rounded-2xl border border-amber-300/20 bg-white/[0.04] px-4 py-3 text-left transition hover:border-amber-300/70 hover:bg-amber-400/12 active:scale-[0.99]"
            >
              <div className="min-w-0 pr-3">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-bold text-white group-hover:text-amber-200">
                    {movie.title}
                  </span>
                  {idx === 0 && (
                    <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-300">
                      Latest
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-[11px] text-amber-100/60">
                  {movie.genre} • {movie.tagline}
                </p>
              </div>
              <span className="flex-shrink-0 rounded-xl border border-amber-300/30 bg-black/45 px-2.5 py-1 font-mono text-xs font-bold text-amber-300">
                {movie.year}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
