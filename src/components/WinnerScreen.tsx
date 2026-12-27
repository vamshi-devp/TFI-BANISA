import { useMemo } from 'react';
import { Crown, Film, Home, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import { CARD_BY_ID } from '../data';
import type { PublicGameState } from '../types/game';
import { CinemaCard } from './CinemaCard';

interface WinnerScreenProps {
  state: PublicGameState;
  myPlayerId: string;
  busy: boolean;
  onRematch: () => void;
  onLobby: () => void;
}

const CONFETTI_COLORS = ['#F5C451', '#FFE082', '#E04F8B', '#1AB8A8', '#EF4444', '#FFFFFF'];

export function WinnerScreen({ state, myPlayerId, busy, onRematch, onLobby }: WinnerScreenProps) {
  const winner = state.players.find((p) => p.id === state.winnerId);
  const isMe = winner?.id === myPlayerId;
  const isHost = state.hostId === myPlayerId;

  const standings = useMemo(
    () =>
      [...state.players].sort((a, b) => {
        if (a.id === state.winnerId) return -1;
        if (b.id === state.winnerId) return 1;
        if (a.cardCount !== b.cardCount) return a.cardCount - b.cardCount;
        return b.moviesLinkedCount - a.moviesLinkedCount;
      }),
    [state.players, state.winnerId]
  );

  const confettiPieces = useMemo(
    () =>
      Array.from({ length: 34 }, (_, idx) => ({
        id: idx,
        left: `${(idx * 29) % 100}%`,
        delay: `${(idx % 9) * 0.32}s`,
        duration: `${3.2 + (idx % 5) * 0.45}s`,
        color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
        width: idx % 2 === 0 ? 10 : 7,
        height: idx % 3 === 0 ? 16 : 9,
      })),
    []
  );

  const winningCard = state.topCardId ? CARD_BY_ID[state.topCardId] : null;
  const prevCard = state.previousTopCardId ? CARD_BY_ID[state.previousTopCardId] : null;

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-8 sm:px-6">
      {/* Golden film confetti shower */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        {confettiPieces.map((p) => (
          <span
            key={p.id}
            className="animate-confetti-fall absolute -top-6 rounded-sm opacity-90"
            style={{
              left: p.left,
              width: p.width,
              height: p.height,
              backgroundColor: p.color,
              animationDelay: p.delay,
              animationDuration: p.duration,
            }}
          />
        ))}
      </div>

      <div className="relative z-10 w-full max-w-2xl overflow-hidden rounded-3xl border-2 border-amber-300/60 bg-[#1A0B10]/94 p-6 text-center shadow-[0_30px_100px_rgba(245,196,81,0.28)] backdrop-blur-xl sm:p-8">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 text-stone-950 shadow-[0_0_40px_rgba(245,196,81,0.55)]">
          <Trophy className="h-9 w-9" />
        </div>

        <p className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-amber-300/35 bg-amber-400/15 px-3 py-1 text-[11px] font-black uppercase tracking-[0.2em] text-amber-200">
          <Sparkles className="h-3.5 w-3.5 text-amber-300" />
          Blockbuster Victory
        </p>

        <h1 className="mt-3 font-display text-5xl tracking-[0.08em] text-gold-foil leading-none sm:text-6xl">
          {isMe ? 'YOU ARE THE BANISA!' : `${winner?.name ?? 'WINNER'} WINS!`}
        </h1>

        <p className="mt-2 text-sm text-amber-100/75">
          {winner?.moviesLinkedCount ?? 0} movies linked • Cleared every single card!
        </p>

        {/* Winning movie combo showcase */}
        {winningCard && prevCard && state.winningMovieTitle && (
          <div className="mx-auto mt-6 max-w-md rounded-2xl border border-amber-300/30 bg-black/45 p-4">
            <div className="flex items-center justify-center gap-3">
              <CinemaCard card={prevCard} size="xs" />
              <div className="flex flex-col items-center">
                <Film className="h-5 w-5 text-amber-300" />
                <span className="mt-1 max-w-[130px] text-xs font-black text-amber-200 leading-tight">
                  {state.winningMovieTitle}
                </span>
                {state.winningMovieYear && (
                  <span className="font-mono text-[10px] text-amber-100/65">
                    ({state.winningMovieYear})
                  </span>
                )}
              </div>
              <CinemaCard card={winningCard} size="xs" />
            </div>
            <p className="mt-2 text-[10px] font-bold uppercase tracking-widest text-amber-300/80">
              Climax Finishing Combo
            </p>
          </div>
        )}

        {/* Standings */}
        <div className="mt-6 space-y-2 text-left">
          <h2 className="mb-2 text-center text-[11px] font-extrabold uppercase tracking-widest text-amber-200/80">
            Final Box-Office Standings
          </h2>
          {standings.map((player, idx) => (
            <div
              key={player.id}
              className={[
                'flex items-center justify-between rounded-2xl border px-4 py-2.5',
                idx === 0
                  ? 'border-amber-300/60 bg-amber-400/15'
                  : 'border-white/10 bg-black/35',
              ].join(' ')}
            >
              <div className="flex items-center gap-3">
                <span className="w-5 font-display text-xl text-amber-300">#{idx + 1}</span>
                <div
                  className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-black text-stone-950"
                  style={{ backgroundColor: player.avatarColor }}
                >
                  {player.avatarInitials}
                </div>
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-bold text-white">
                    {player.name}
                    {idx === 0 && <Crown className="h-3.5 w-3.5 text-amber-300" />}
                  </div>
                  <span className="text-[11px] text-amber-100/60">
                    {player.moviesLinkedCount} linked • {player.drawsCount} drawn
                  </span>
                </div>
              </div>
              <span className="rounded-lg bg-black/50 px-2.5 py-1 font-mono text-xs font-bold text-amber-200">
                {player.cardCount === 0 ? 'EMPTY' : `${player.cardCount} left`}
              </span>
            </div>
          ))}
        </div>

        {/* Actions */}
        <div className="mt-7 flex flex-col gap-2.5 sm:flex-row">
          {isHost ? (
            <button
              type="button"
              disabled={busy}
              onClick={onRematch}
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 px-5 py-3.5 text-sm font-black uppercase tracking-wider text-stone-950 shadow-lg transition hover:brightness-105 disabled:opacity-50"
            >
              <RotateCcw className="h-4 w-4" />
              {busy ? 'Reshuffling...' : 'Rematch!'}
            </button>
          ) : (
            <div className="flex flex-1 items-center justify-center rounded-2xl border border-amber-300/30 bg-amber-400/10 px-4 py-3 text-xs font-bold text-amber-200">
              Waiting for host to trigger rematch...
            </div>
          )}
          <button
            type="button"
            onClick={onLobby}
            className="flex items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/5 px-5 py-3.5 text-sm font-bold text-amber-100 transition hover:bg-white/10"
          >
            <Home className="h-4 w-4" />
            Lobby
          </button>
        </div>
      </div>
    </div>
  );
}
