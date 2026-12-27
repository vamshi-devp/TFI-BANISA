import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Bot,
  Check,
  Clock,
  Copy,
  Film,
  Flame,
  History,
  LogOut,
  MessageSquare,
  Send,
  SkipForward,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { CARD_BY_ID } from '../data';
import type { ConnectionStatus, PlayMode, PublicGameState } from '../types/game';
import { CinemaCard, CinemaCardBack } from './CinemaCard';
import { GroupChat } from './GroupChat';
import { ConnectionPill } from './ReconnectBanner';
import { ReelLog } from './ReelLog';

interface GameTableProps {
  state: PublicGameState;
  myPlayerId: string;
  myHand: string[];
  mode: PlayMode;
  connectionStatus: ConnectionStatus;
  soundEnabled: boolean;
  busy: boolean;
  banisaBurstName: string | null;
  onToggleSound: () => void;
  onSendChat: (message: string) => void;
  onSubmitMove: (cardId: string, claimedMovie: string) => Promise<boolean>;
  onVoteMove: (approve: boolean) => Promise<boolean>;
  onDrawCard: () => void;
  onPassTurn: () => void;
  onCallBanisa: () => void;
  onSimulateDisconnect?: () => void;
  onOpenRules: (tab: 'rules' | 'deck') => void;
  onLeave: () => void;
}

export function GameTable({
  state,
  myPlayerId,
  myHand,
  mode,
  connectionStatus,
  soundEnabled,
  busy,
  banisaBurstName,
  onToggleSound,
  onSendChat,
  onSubmitMove,
  onVoteMove,
  onDrawCard,
  onPassTurn,
  onCallBanisa,
  onSimulateDisconnect,
  onOpenRules,
  onLeave,
}: GameTableProps) {
  const [logOpen, setLogOpen] = useState(false);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [seenChatCount, setSeenChatCount] = useState(state.chat.length);
  const [copiedCode, setCopiedCode] = useState(false);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [movieInput, setMovieInput] = useState('');
  const [shakingCardId, setShakingCardId] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  const pending = state.pendingMove;
  const isMyTurn = state.currentTurnPlayerId === myPlayerId && state.status === 'playing' && !pending;
  const me = state.players.find((p) => p.id === myPlayerId);
  const currentTurnPlayer = state.players.find((p) => p.id === state.currentTurnPlayerId);
  const topCard = state.topCardId ? CARD_BY_ID[state.topCardId] : null;
  const pendingCard = pending ? CARD_BY_ID[pending.cardId] : null;
  const selectedCard = selectedCardId ? CARD_BY_ID[selectedCardId] : null;

  const opponents = useMemo(
    () =>
      [...state.players]
        .filter((p) => p.id !== myPlayerId)
        .sort((a, b) => a.seatIndex - b.seatIndex),
    [state.players, myPlayerId]
  );

  const handCards = useMemo(
    () =>
      myHand
        .map((id) => CARD_BY_ID[id])
        .filter(Boolean)
        .sort((a, b) => a.number - b.number),
    [myHand]
  );

  // Clear selected card if no longer in hand or turn changed
  useEffect(() => {
    if (selectedCardId && (!myHand.includes(selectedCardId) || !isMyTurn)) {
      setSelectedCardId(null);
      setMovieInput('');
    }
  }, [myHand, selectedCardId, isMyTurn]);

  // Track unread chat messages on mobile
  useEffect(() => {
    if (mobileChatOpen) {
      setSeenChatCount(state.chat.length);
    }
  }, [mobileChatOpen, state.chat.length]);

  const unreadChat = mobileChatOpen ? 0 : Math.max(0, state.chat.length - seenChatCount);

  // Turn countdown
  useEffect(() => {
    const limit = state.settings.turnTimerSeconds;
    if (!limit || !state.turnStartedAt || state.status !== 'playing' || pending) {
      setSecondsLeft(null);
      return;
    }
    const update = () => {
      const elapsed = (Date.now() - new Date(state.turnStartedAt!).getTime()) / 1000;
      setSecondsLeft(Math.max(0, Math.ceil(limit - elapsed)));
    };
    update();
    const id = window.setInterval(update, 500);
    return () => window.clearInterval(id);
  }, [state.turnStartedAt, state.settings.turnTimerSeconds, state.status, pending]);

  const handleCardTap = (cardId: string) => {
    if (busy) return;
    if (pending) {
      setShakingCardId(cardId);
      window.setTimeout(() => setShakingCardId(null), 460);
      return;
    }
    if (!isMyTurn) {
      setShakingCardId(cardId);
      window.setTimeout(() => setShakingCardId(null), 460);
      return;
    }
    if (selectedCardId === cardId) {
      setSelectedCardId(null);
      setMovieInput('');
    } else {
      setSelectedCardId(cardId);
    }
  };

  const handleSubmitClaim = async (e?: React.FormEvent, overrideMovie?: string) => {
    if (e) e.preventDefault();
    if (!selectedCardId || busy) return;
    const claimed = (overrideMovie ?? movieInput).trim();
    if (!claimed) return;
    const ok = await onSubmitMove(selectedCardId, claimed);
    if (ok) {
      setSelectedCardId(null);
      setMovieInput('');
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(state.roomCode);
    } catch {
      // ignore
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1600);
  };

  const otherPlayersCount = Math.max(1, state.players.length - 1);
  const canIVote = Boolean(pending && pending.playerId !== myPlayerId);
  const myVote = pending
    ? pending.approvals.includes(myPlayerId)
      ? 'up'
      : pending.rejections.includes(myPlayerId)
        ? 'down'
        : null
    : null;
  const canCallBanisa = myHand.length === 1 && me && !me.calledBanisa && !pending;

  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-hidden pb-3 pt-2 sm:pb-4">
      {/* BANISA! Marquee Flash */}
      {banisaBurstName && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center">
          <div className="animate-banisa-flash rounded-3xl border-2 border-amber-200 bg-gradient-to-r from-rose-700 via-amber-500 to-rose-700 px-8 py-5 text-center shadow-[0_0_80px_rgba(245,196,81,0.85)]">
            <span className="block font-display text-5xl sm:text-7xl tracking-[0.12em] text-white drop-shadow-lg leading-none">
              BANISA!
            </span>
            <span className="mt-1 block text-xs sm:text-sm font-black uppercase tracking-widest text-amber-100">
              {banisaBurstName} has 1 card left!
            </span>
          </div>
        </div>
      )}

      {/* ==================== TOP HUD BAR ==================== */}
      <header className="relative z-20 mx-auto flex w-full max-w-[1380px] items-center justify-between gap-2 px-3 sm:px-5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onLeave}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-black/45 text-amber-100/80 transition hover:bg-white/10 hover:text-white"
            title="Leave room"
            aria-label="Leave room"
          >
            <LogOut className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-amber-300/30 bg-black/45 px-2.5 font-mono text-xs font-extrabold tracking-widest text-amber-200 transition hover:border-amber-300/70"
            title="Copy room code"
          >
            <span>{state.roomCode}</span>
            {copiedCode ? (
              <Check className="h-3.5 w-3.5 text-emerald-300" />
            ) : (
              <Copy className="h-3 w-3 text-amber-300/75" />
            )}
          </button>

          <ConnectionPill status={connectionStatus} />
        </div>

        <div className="flex items-center gap-1.5">
          {mode === 'mock' && onSimulateDisconnect && (
            <button
              type="button"
              onClick={onSimulateDisconnect}
              className="hidden sm:inline-flex h-9 items-center gap-1 rounded-xl border border-amber-300/20 bg-black/40 px-2.5 text-[10px] font-bold uppercase tracking-wide text-amber-200/75 transition hover:border-amber-300/50 hover:text-amber-100"
              title="Simulate temporary internet loss"
            >
              <WifiOff className="h-3 w-3" />
              Test Drop
            </button>
          )}
          <button
            type="button"
            onClick={onToggleSound}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-black/45 text-amber-100/80 transition hover:bg-white/10"
            title={soundEnabled ? 'Mute sound' : 'Unmute sound'}
            aria-label="Toggle sound"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4 text-amber-300" /> : <VolumeX className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => onOpenRules('rules')}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-black/45 text-amber-100/80 transition hover:bg-white/10"
            title="Rules"
            aria-label="Rules"
          >
            <BookOpen className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setLogOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-amber-300/30 bg-black/45 px-2.5 text-xs font-bold text-amber-100 transition hover:bg-white/10"
            title="Reel History"
          >
            <History className="h-4 w-4 text-amber-300" />
            <span className="hidden sm:inline">Reel</span>
          </button>
          {/* Mobile Chat Toggle */}
          <button
            type="button"
            onClick={() => setMobileChatOpen(true)}
            className="relative inline-flex h-9 items-center gap-1.5 rounded-xl border border-amber-300/45 bg-amber-400/15 px-2.5 text-xs font-bold text-amber-200 transition hover:bg-amber-400/25 lg:hidden"
            aria-label="Open group chat"
          >
            <MessageSquare className="h-4 w-4" />
            <span>Chat</span>
            {(unreadChat > 0 || pending) && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-black text-white">
                {pending ? '!' : unreadChat}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* ==================== MAIN SPLIT: TABLE (LEFT) + GROUP CHAT (RIGHT) ==================== */}
      <div className="mx-auto mt-2 grid w-full max-w-[1380px] flex-1 gap-4 px-3 sm:px-5 lg:grid-cols-[1fr_340px]">
        {/* LEFT COLUMN: Opponents + Central Table + Hand */}
        <div className="flex min-w-0 flex-col justify-between gap-2">
          {/* Opponents Strip */}
          <section className="flex items-center justify-start gap-2.5 overflow-x-auto pb-1.5 pt-2 no-scrollbar sm:justify-center sm:flex-wrap sm:gap-3">
            {opponents.map((opp) => {
              const isActive = state.currentTurnPlayerId === opp.id;
              const votedUp = pending?.approvals.includes(opp.id);
              const votedDown = pending?.rejections.includes(opp.id);
              return (
                <div
                  key={opp.id}
                  className={[
                    'relative flex flex-shrink-0 items-center gap-2.5 rounded-2xl border px-3 py-2 transition-all duration-300',
                    isActive
                      ? 'border-amber-300 bg-gradient-to-r from-amber-500/25 via-rose-900/60 to-amber-500/25 shadow-[0_0_24px_rgba(245,196,81,0.38)]'
                      : 'border-white/12 bg-black/45',
                  ].join(' ')}
                >
                  {isActive && (
                    <span className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-amber-300 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-stone-950 shadow">
                      {pending ? 'CLAIMING' : 'PLAYING'}
                    </span>
                  )}
                  <div className="relative">
                    <div
                      className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-black text-stone-950"
                      style={{ backgroundColor: opp.avatarColor }}
                    >
                      {opp.avatarInitials}
                    </div>
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#190B10] ${
                        opp.isOnline ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
                      }`}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="max-w-[92px] truncate text-xs font-bold text-white">
                        {opp.name}
                      </span>
                      {opp.isBot && <Bot className="h-3 w-3 text-teal-300" />}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-amber-200">
                        {opp.cardCount} {opp.cardCount === 1 ? 'card' : 'cards'}
                      </span>
                      {votedUp && <span className="text-xs" title="Voted Right">👍</span>}
                      {votedDown && <span className="text-xs" title="Voted Wrong">👎</span>}
                      {opp.cardCount === 1 && !votedUp && !votedDown && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-rose-500 px-1.5 py-0.5 text-[9px] font-black uppercase text-white animate-pulse">
                          <Flame className="h-2.5 w-2.5" /> BANISA
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </section>

          {/* Central Felt Table */}
          <main className="flex flex-1 flex-col items-center justify-center">
            <div className="felt-table relative flex w-full max-w-3xl flex-col items-center justify-center rounded-[2.25rem] border border-amber-400/35 px-4 py-5 sm:rounded-[3.2rem] sm:px-7 sm:py-6">
              <div className="pointer-events-none absolute inset-2.5 rounded-[1.8rem] border border-amber-300/20 sm:inset-3.5 sm:rounded-[2.8rem]" />

              {/* Turn indicator */}
              <div className="relative z-10 mb-3 flex items-center gap-2 rounded-full border border-amber-300/35 bg-black/55 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider shadow-lg">
                {pending ? (
                  <>
                    <span className="h-2 w-2 rounded-full bg-amber-300 animate-pulse" />
                    <span className="text-amber-200">
                      Group Vote — Is &ldquo;{pending.claimedMovie}&rdquo; right?
                    </span>
                  </>
                ) : isMyTurn ? (
                  <>
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="text-amber-200">Your Turn — Pick a card &amp; say the movie</span>
                  </>
                ) : (
                  <>
                    <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                    <span className="text-amber-100/85">
                      {currentTurnPlayer?.name ?? 'Player'}&apos;s Turn
                    </span>
                  </>
                )}
                {secondsLeft !== null && (
                  <span
                    className={`ml-1 inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                      secondsLeft <= 10 ? 'bg-red-500/30 text-red-200 animate-pulse' : 'bg-white/10 text-amber-200'
                    }`}
                  >
                    <Clock className="h-2.5 w-2.5" />
                    {secondsLeft}s
                  </span>
                )}
              </div>

              {/* Decks row: Draw Reel + Top Card (+ Claimed Pending Card!) */}
              <div className="relative z-10 flex flex-wrap items-center justify-center gap-3 sm:gap-6">
                {/* Draw Pile */}
                <div className="relative flex flex-col items-center">
                  <div className="pointer-events-none absolute -left-1 top-1 h-full w-full rounded-2xl border border-amber-500/30 bg-[#2b0912]" />
                  <CinemaCardBack
                    size="sm"
                    count={state.drawPileCount}
                    clickable={isMyTurn && !state.hasDrawnThisTurn && !busy}
                    onClick={() => {
                      if (isMyTurn && !state.hasDrawnThisTurn && !busy) onDrawCard();
                    }}
                  />
                  <span className="mt-1.5 text-[10px] font-bold uppercase tracking-widest text-amber-200/75">
                    Draw Deck
                  </span>
                </div>

                {/* Top Card */}
                <div className="flex flex-col items-center">
                  {topCard ? (
                    <CinemaCard
                      key={`${state.moveVersion}-${topCard.id}`}
                      card={topCard}
                      size="md"
                      slamming={state.lastCombo !== null && !pending}
                      className="shadow-[0_18px_45px_rgba(0,0,0,0.7)]"
                    />
                  ) : (
                    <CinemaCardBack size="md" />
                  )}
                  <span className="mt-1.5 text-[10px] font-bold uppercase tracking-widest text-amber-300">
                    Top Card
                  </span>
                </div>

                {/* Pending Claimed Card (awaiting 👍 / 👎) */}
                {pending && pendingCard && (
                  <div className="animate-combo-pop flex flex-col items-center">
                    <CinemaCard card={pendingCard} size="md" pending />
                    <span className="mt-1.5 rounded-full bg-amber-300 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-stone-950">
                      Claimed by {pending.playerName}
                    </span>
                  </div>
                )}
              </div>

              {/* Voting Panel OR Last Approved Movie Banner */}
              <div className="relative z-10 mt-3 w-full max-w-md text-center">
                {pending ? (
                  <div className="animate-combo-pop rounded-2xl border border-amber-300/60 bg-black/75 p-3.5 shadow-2xl backdrop-blur-md">
                    <div className="flex items-center justify-center gap-1.5 text-sm font-black text-gold-foil">
                      <Film className="h-4 w-4 text-amber-300" />
                      <span>&ldquo;{pending.claimedMovie}&rdquo;</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-amber-100/75">
                      {CARD_BY_ID[pending.fromCardId]?.name} × {pendingCard?.name}
                    </p>
                    <p className="mt-1 font-mono text-[11px] font-bold text-emerald-300">
                      Thumbs Up: {pending.approvals.length}/{otherPlayersCount} • Everyone must 👍 to pass
                    </p>
                    {canIVote ? (
                      <div className="mt-3 flex items-center justify-center gap-3">
                        <button
                          type="button"
                          disabled={busy || myVote !== null}
                          onClick={() => onVoteMove(true)}
                          className={[
                            'inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black uppercase tracking-wider transition',
                            myVote === 'up'
                              ? 'bg-emerald-400 text-emerald-950'
                              : 'bg-gradient-to-r from-emerald-400 to-teal-400 text-emerald-950 shadow-lg hover:brightness-105 disabled:opacity-45',
                          ].join(' ')}
                        >
                          <ThumbsUp className="h-4 w-4" />
                          {myVote === 'up' ? 'Voted Right' : 'Right (Pass)'}
                        </button>
                        <button
                          type="button"
                          disabled={busy || myVote !== null}
                          onClick={() => onVoteMove(false)}
                          className={[
                            'inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black uppercase tracking-wider transition',
                            myVote === 'down'
                              ? 'bg-red-400 text-red-950'
                              : 'bg-gradient-to-r from-red-500 to-rose-600 text-white shadow-lg hover:brightness-105 disabled:opacity-45',
                          ].join(' ')}
                        >
                          <ThumbsDown className="h-4 w-4" />
                          {myVote === 'down' ? 'Voted Wrong' : 'Wrong (+1 Card)'}
                        </button>
                      </div>
                    ) : (
                      <p className="mt-2 text-[11px] font-semibold text-amber-200/80">
                        Waiting for other players to give 👍 or 👎...
                      </p>
                    )}
                  </div>
                ) : state.lastCombo ? (
                  <div
                    key={state.lastCombo.id}
                    className="animate-combo-pop inline-flex max-w-full flex-col items-center rounded-2xl border border-amber-300/40 bg-black/60 px-4 py-2 backdrop-blur-md"
                  >
                    <div className="flex items-center gap-1.5 text-xs sm:text-sm font-black text-gold-foil">
                      <Film className="h-3.5 w-3.5 text-amber-300" />
                      <span className="truncate">&ldquo;{state.lastCombo.movieTitle}&rdquo;</span>
                    </div>
                    <span className="mt-0.5 text-[10px] text-amber-100/70">
                      {CARD_BY_ID[state.lastCombo.fromCardId]?.shortName} ×{' '}
                      {CARD_BY_ID[state.lastCombo.toCardId]?.shortName} • approved by group
                    </span>
                  </div>
                ) : (
                  <p className="py-1 text-xs text-amber-100/65">
                    No hints! Pick a card, type the matching Telugu movie, and let the group decide.
                  </p>
                )}
              </div>
            </div>
          </main>

          {/* Claim Input Bar (appears when you select a card on your turn) */}
          {isMyTurn && selectedCard && (
            <form
              onSubmit={handleSubmitClaim}
              className="animate-combo-pop flex flex-col gap-2 rounded-2xl border border-amber-300/65 bg-[#220E14]/95 p-3 shadow-2xl sm:flex-row sm:items-center"
            >
              <div className="flex items-center justify-between gap-2 sm:justify-start">
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400/20 px-2.5 py-1 text-xs font-extrabold text-amber-200">
                  <Film className="h-3.5 w-3.5 text-amber-300" />
                  {selectedCard.name}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCardId(null);
                    setMovieInput('');
                  }}
                  className="rounded-lg p-1 text-amber-200/70 hover:bg-white/10 sm:hidden"
                  aria-label="Cancel card selection"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <input
                type="text"
                autoFocus
                maxLength={80}
                value={movieInput}
                onChange={(e) => setMovieInput(e.target.value)}
                placeholder={`Type movie linking ${topCard?.shortName ?? 'top'} + ${selectedCard.shortName}...`}
                className="min-w-0 flex-1 rounded-xl border border-amber-300/35 bg-black/55 px-3 py-2 text-sm font-semibold text-white placeholder:text-amber-100/40 focus:border-amber-300 focus:outline-none"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={busy || !movieInput.trim()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 px-4 py-2 text-xs font-black uppercase tracking-wider text-stone-950 shadow-lg transition hover:brightness-105 disabled:opacity-45 sm:flex-none"
                >
                  <Send className="h-3.5 w-3.5" />
                  Pass Movie
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCardId(null);
                    setMovieInput('');
                  }}
                  className="hidden rounded-xl border border-white/15 bg-white/5 p-2 text-amber-200/70 hover:bg-white/10 sm:inline-flex"
                  aria-label="Cancel card selection"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </form>
          )}

          {/* Action Row + Hand */}
          <section>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/30 bg-black/50 px-3 py-1 text-xs font-bold text-amber-100">
                Your Hand ({myHand.length})
              </span>

              <div className="flex items-center gap-2">
                {canCallBanisa && (
                  <button
                    type="button"
                    onClick={onCallBanisa}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 via-amber-400 to-rose-500 px-3.5 py-2 text-xs font-black uppercase tracking-wider text-stone-950 shadow-lg animate-pulse"
                  >
                    <Flame className="h-4 w-4 fill-stone-950" />
                    Call BANISA!
                  </button>
                )}

                {isMyTurn && !state.hasDrawnThisTurn && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onDrawCard}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/45 bg-black/55 px-3.5 py-2 text-xs font-bold text-amber-200 transition hover:border-amber-200 hover:bg-amber-400/15 disabled:opacity-45"
                  >
                    No Card • Draw 1
                  </button>
                )}

                {isMyTurn && state.hasDrawnThisTurn && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onPassTurn}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/60 bg-amber-400/20 px-4 py-2 text-xs font-extrabold text-amber-200 transition hover:bg-amber-400/30 disabled:opacity-45"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                    Pass Turn
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-3xl border border-amber-400/25 bg-black/45 px-2.5 pb-3 pt-4 backdrop-blur-md">
              <div className="flex items-end gap-2.5 overflow-x-auto pb-1 pt-2 no-scrollbar sm:justify-center sm:gap-3">
                {handCards.map((card) => (
                  <CinemaCard
                    key={card.id}
                    card={card}
                    size="md"
                    selected={selectedCardId === card.id}
                    isNewDraw={state.drawnCardId === card.id}
                    shaking={shakingCardId === card.id}
                    disabled={busy}
                    onClick={() => handleCardTap(card.id)}
                  />
                ))}
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: Desktop Live Group Chat */}
        <aside className="hidden lg:flex lg:h-[calc(100vh-5.5rem)] lg:sticky lg:top-16 lg:flex-col">
          <GroupChat
            messages={state.chat}
            myPlayerId={myPlayerId}
            players={state.players}
            pendingMove={pending}
            selectedCardId={selectedCardId}
            isMyTurn={isMyTurn}
            onSendChat={onSendChat}
            onSubmitMoveWithMovie={(mv) => handleSubmitClaim(undefined, mv)}
            onVoteMove={onVoteMove}
          />
        </aside>
      </div>

      {/* Mobile Group Chat Drawer */}
      {mobileChatOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end bg-black/75 p-2 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileChatOpen(false)}
        >
          <div className="h-[78vh] w-full" onClick={(e) => e.stopPropagation()}>
            <GroupChat
              messages={state.chat}
              myPlayerId={myPlayerId}
              players={state.players}
              pendingMove={pending}
              selectedCardId={selectedCardId}
              isMyTurn={isMyTurn}
              onSendChat={onSendChat}
              onSubmitMoveWithMovie={(mv) => {
                handleSubmitClaim(undefined, mv);
                setMobileChatOpen(false);
              }}
              onVoteMove={onVoteMove}
              onCloseMobile={() => setMobileChatOpen(false)}
            />
          </div>
        </div>
      )}

      <ReelLog logs={state.logs} open={logOpen} onClose={() => setLogOpen(false)} />
    </div>
  );
}
