import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Film,
  MessageSquare,
  Send,
  ThumbsDown,
  ThumbsUp,
  X,
  XCircle,
} from 'lucide-react';
import { CARD_BY_ID } from '../data';
import type { ChatMessage, PendingMove, PlayerPublic } from '../types/game';

interface GroupChatProps {
  messages: ChatMessage[];
  myPlayerId: string;
  players: PlayerPublic[];
  pendingMove: PendingMove | null;
  selectedCardId: string | null;
  isMyTurn: boolean;
  onSendChat: (message: string) => void;
  onSubmitMoveWithMovie?: (movieName: string) => void;
  onVoteMove: (approve: boolean) => void;
  onCloseMobile?: () => void;
  compact?: boolean;
}

export function GroupChat({
  messages,
  myPlayerId,
  players,
  pendingMove,
  selectedCardId,
  isMyTurn,
  onSendChat,
  onSubmitMoveWithMovie,
  onVoteMove,
  onCloseMobile,
}: GroupChatProps) {
  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, pendingMove?.id]);

  const otherPlayersCount = Math.max(1, players.length - 1);
  const myVote = pendingMove
    ? pendingMove.approvals.includes(myPlayerId)
      ? 'up'
      : pendingMove.rejections.includes(myPlayerId)
        ? 'down'
        : null
    : null;
  const canVote = Boolean(pendingMove && pendingMove.playerId !== myPlayerId);
  const selectedCard = selectedCardId ? CARD_BY_ID[selectedCardId] : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    setText('');
    // Always post into group chat. If the user has a card selected on their turn,
    // allow one-tap claiming directly from the chat input!
    // nnbhjb
    onSendChat(trimmed);
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-amber-400/30 bg-[#14080C]/94 shadow-2xl backdrop-blur-xl">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-amber-400/20 bg-black/40 px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-400/20 text-amber-300">
            <MessageSquare className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-display text-lg tracking-wider text-gold-foil leading-none">
              GROUP CHAT
            </h3>
            <p className="text-[10px] text-amber-100/55">
              Say the matching movie &amp; vote 👍/👎
            </p>
          </div>
        </div>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-xl p-1.5 text-amber-200/70 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close chat"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Live pending move voting pinned card inside chat */}
      {pendingMove && (
        <div className="border-b border-amber-300/30 bg-gradient-to-r from-amber-500/18 via-rose-900/35 to-amber-500/18 p-3">
          <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-amber-300">
            <Film className="h-3.5 w-3.5" />
            <span>Voting on {pendingMove.playerName}&apos;s Claim</span>
          </div>
          <p className="mt-1 text-xs text-white">
            <span className="font-semibold text-amber-200">
              {CARD_BY_ID[pendingMove.fromCardId]?.shortName}
            </span>{' '}
            ×{' '}
            <span className="font-semibold text-amber-200">
              {CARD_BY_ID[pendingMove.cardId]?.shortName}
            </span>{' '}
            → <strong className="text-amber-300">&ldquo;{pendingMove.claimedMovie}&rdquo;</strong>
          </p>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-bold text-emerald-300">
              {pendingMove.approvals.length}/{otherPlayersCount} 👍
            </span>
            {canVote ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onVoteMove(true)}
                  disabled={myVote !== null}
                  className={[
                    'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition',
                    myVote === 'up'
                      ? 'bg-emerald-400 text-emerald-950'
                      : 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/35 disabled:opacity-50',
                  ].join(' ')}
                >
                  <ThumbsUp className="h-3 w-3" /> Right
                </button>
                <button
                  type="button"
                  onClick={() => onVoteMove(false)}
                  disabled={myVote !== null}
                  className={[
                    'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition',
                    myVote === 'down'
                      ? 'bg-red-400 text-red-950'
                      : 'border border-red-400/50 bg-red-500/20 text-red-200 hover:bg-red-500/35 disabled:opacity-50',
                  ].join(' ')}
                >
                  <ThumbsDown className="h-3 w-3" /> Wrong
                </button>
              </div>
            ) : (
              <span className="text-[10px] font-semibold text-amber-100/65">
                Waiting for everyone&apos;s 👍
              </span>
            )}
          </div>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 space-y-2 overflow-y-auto px-3 py-3">
        {messages.length === 0 ? (
          <p className="py-8 text-center text-xs text-amber-100/45">
            Drop movie names &amp; banter here!
          </p>
        ) : (
          messages.map((msg) => {
            const isMe = msg.playerId === myPlayerId;
            if (msg.type === 'claim') {
              return (
                <div
                  key={msg.id}
                  className="rounded-2xl border border-amber-300/40 bg-amber-500/15 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                    <Film className="h-3 w-3" />
                    {msg.playerName} claimed
                  </div>
                  <p className="mt-0.5 font-bold text-white">{msg.message}</p>
                </div>
              );
            }
            if (msg.type === 'vote_pass') {
              return (
                <div
                  key={msg.id}
                  className="flex items-start gap-2 rounded-2xl border border-emerald-400/35 bg-emerald-500/12 px-3 py-2 text-[11px] font-semibold text-emerald-200"
                >
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-emerald-300" />
                  <span>{msg.message}</span>
                </div>
              );
            }
            if (msg.type === 'vote_fail') {
              return (
                <div
                  key={msg.id}
                  className="flex items-start gap-2 rounded-2xl border border-red-400/35 bg-red-500/15 px-3 py-2 text-[11px] font-semibold text-red-200"
                >
                  <XCircle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-red-300" />
                  <span>{msg.message}</span>
                </div>
              );
            }
            if (msg.type === 'system') {
              return (
                <div key={msg.id} className="px-2 py-1 text-center text-[10px] font-medium text-amber-100/50">
                  {msg.message}
                </div>
              );
            }
            return (
              <div key={msg.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                <span className="mb-0.5 px-1 text-[10px] font-bold text-amber-200/70">
                  {isMe ? 'You' : msg.playerName}
                </span>
                <div
                  className={[
                    'max-w-[85%] break-words rounded-2xl px-3 py-1.5 text-xs leading-snug',
                    isMe
                      ? 'rounded-tr-sm bg-amber-400 text-stone-950 font-semibold'
                      : 'rounded-tl-sm border border-white/10 bg-white/10 text-amber-50',
                  ].join(' ')}
                >
                  {msg.message}
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {/* Composer */}
      <form onSubmit={handleSubmit} className="border-t border-amber-400/20 bg-black/45 p-2.5">
        {isMyTurn && selectedCard && !pendingMove && onSubmitMoveWithMovie && text.trim() && (
          <button
            type="button"
            onClick={() => {
              const mv = text.trim();
              if (!mv) return;
              setText('');
              onSubmitMoveWithMovie(mv);
            }}
            className="mb-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-300 to-orange-400 px-3 py-1.5 text-[11px] font-black uppercase tracking-wider text-stone-950 shadow"
          >
            <Film className="h-3.5 w-3.5" />
            Pass {selectedCard.shortName} with &ldquo;{text.trim()}&rdquo;
          </button>
        )}
        <div className="flex items-center gap-2">
          <input
            type="text"
            maxLength={140}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              isMyTurn && selectedCard && !pendingMove
                ? `Type movie linking ${selectedCard.shortName}...`
                : 'Type movie name or chat...'
            }
            className="min-w-0 flex-1 rounded-xl border border-amber-300/25 bg-black/50 px-3 py-2 text-xs text-white placeholder:text-amber-100/40 focus:border-amber-300 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!text.trim()}
            className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-amber-400 text-stone-950 transition hover:brightness-105 disabled:opacity-40"
            aria-label="Send message"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
