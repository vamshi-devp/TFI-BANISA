import { useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Crown,
  Link2,
  LogOut,
  Play,
  Settings2,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { MAX_PLAYERS, MIN_PLAYERS } from '../lib/engine';
import { buildShareLink } from '../lib/roomService';
import type { ConnectionStatus, PlayMode, PublicGameState, RoomSettings } from '../types/game';
import { ConnectionPill } from './ReconnectBanner';

interface WaitingRoomProps {
  state: PublicGameState;
  myPlayerId: string;
  mode: PlayMode;
  connectionStatus: ConnectionStatus;
  busy: boolean;
  onStart: () => void;
  onAddBot: () => void;
  onRemovePlayer: (playerId: string) => void;
  onUpdateSettings: (patch: Partial<RoomSettings>) => void;
  onLeave: () => void;
}

export function WaitingRoom({
  state,
  myPlayerId,
  mode,
  connectionStatus,
  busy,
  onStart,
  onAddBot,
  onRemovePlayer,
  onUpdateSettings,
  onLeave,
}: WaitingRoomProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const isHost = state.hostId === myPlayerId;
  const shareLink = buildShareLink(state.roomCode);
  const canStart = state.players.length >= MIN_PLAYERS;

  const copy = async (text: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const input = document.createElement('textarea');
      input.value = text;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
    }
    if (type === 'code') {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } else {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    }
  };

  const orderedPlayers = [...state.players].sort((a, b) => a.seatIndex - b.seatIndex);
  const emptySlots = Math.max(0, MAX_PLAYERS - orderedPlayers.length);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-8 sm:px-6">
      <div className="w-full max-w-4xl">
        {/* Top bar */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onLeave}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-bold text-amber-100 transition hover:bg-white/10"
          >
            <LogOut className="h-3.5 w-3.5" />
            Leave Room
          </button>

          <div className="flex items-center gap-2">
            <span className="rounded-full border border-amber-300/30 bg-amber-400/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-200">
              {mode === 'mock' ? 'Practice Lobby' : 'Live Private Room'}
            </span>
            <ConnectionPill status={connectionStatus} />
          </div>
        </div>

        {/* Main Card */}
        <div className="overflow-hidden rounded-3xl border border-amber-400/35 bg-[#190B10]/92 shadow-[0_24px_80px_rgba(0,0,0,0.75)] backdrop-blur-xl">
          {/* Invite Header */}
          <div className="border-b border-amber-400/20 bg-gradient-to-r from-amber-500/15 via-rose-800/20 to-amber-500/15 p-5 sm:p-7">
            <div className="flex flex-col items-center justify-between gap-5 sm:flex-row">
              <div className="text-center sm:text-left">
                <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-amber-300">
                  Private Screening Room
                </p>
                <h1 className="mt-1 font-display text-5xl tracking-[0.2em] text-gold-foil leading-none sm:text-6xl">
                  {state.roomCode}
                </h1>
                <p className="mt-1.5 text-xs text-amber-100/70">
                  Share the code or invite link • {state.players.length}/{MAX_PLAYERS} seats filled
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => copy(state.roomCode, 'code')}
                  className="inline-flex items-center gap-2 rounded-2xl border border-amber-300/35 bg-black/45 px-4 py-2.5 text-xs font-bold text-amber-100 transition hover:border-amber-300 hover:bg-black/65"
                >
                  {copiedCode ? <Check className="h-4 w-4 text-emerald-300" /> : <Copy className="h-4 w-4 text-amber-300" />}
                  {copiedCode ? 'Code Copied!' : 'Copy Code'}
                </button>
                <button
                  type="button"
                  onClick={() => copy(shareLink, 'link')}
                  className="inline-flex items-center gap-2 rounded-2xl bg-amber-400/20 border border-amber-300/50 px-4 py-2.5 text-xs font-bold text-amber-200 transition hover:bg-amber-400/30"
                >
                  {copiedLink ? <Check className="h-4 w-4 text-emerald-300" /> : <Link2 className="h-4 w-4 text-amber-300" />}
                  {copiedLink ? 'Link Copied!' : 'Copy Invite Link'}
                </button>
              </div>
            </div>
          </div>

          <div className="grid gap-6 p-5 sm:grid-cols-[1.25fr_0.9fr] sm:p-7">
            {/* Player seats */}
            <div>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-amber-200">
                  <Users className="h-4 w-4 text-amber-300" /> Theatre Seats ({orderedPlayers.length}/{MAX_PLAYERS})
                </h2>
                {mode === 'mock' && isHost && orderedPlayers.length < MAX_PLAYERS && (
                  <button
                    type="button"
                    onClick={onAddBot}
                    className="inline-flex items-center gap-1 rounded-xl border border-amber-300/35 bg-amber-400/15 px-2.5 py-1 text-[11px] font-bold text-amber-200 transition hover:bg-amber-400/25"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Add Bot
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {orderedPlayers.map((player) => (
                  <div
                    key={player.id}
                    className={[
                      'flex items-center justify-between rounded-2xl border px-3.5 py-3 transition',
                      player.id === myPlayerId
                        ? 'border-amber-300/60 bg-amber-400/10'
                        : 'border-white/10 bg-black/35',
                    ].join(' ')}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="relative">
                        <div
                          className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-black text-stone-950 shadow-inner"
                          style={{ backgroundColor: player.avatarColor }}
                        >
                          {player.avatarInitials}
                        </div>
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#190B10] ${
                            player.isOnline ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
                          }`}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-white">
                            {player.name}
                          </span>
                          {player.id === myPlayerId && (
                            <span className="text-[10px] font-bold text-amber-300">(You)</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] font-semibold text-amber-100/60">
                          {player.isHost && (
                            <span className="inline-flex items-center gap-0.5 text-amber-300">
                              <Crown className="h-3 w-3" /> Host
                            </span>
                          )}
                          {player.isBot && (
                            <span className="inline-flex items-center gap-0.5 text-teal-300">
                              <Bot className="h-3 w-3" /> TFI Bot
                            </span>
                          )}
                          {!player.isHost && !player.isBot && <span>Seat {player.seatIndex + 1}</span>}
                        </div>
                      </div>
                    </div>

                    {mode === 'mock' && isHost && player.isBot && (
                      <button
                        type="button"
                        onClick={() => onRemovePlayer(player.id)}
                        className="rounded-lg p-1.5 text-amber-100/45 transition hover:bg-red-500/20 hover:text-red-300"
                        aria-label={`Remove ${player.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}

                {Array.from({ length: emptySlots }).map((_, idx) => (
                  <div
                    key={`empty-${idx}`}
                    className="flex items-center gap-3 rounded-2xl border border-dashed border-amber-300/20 bg-black/20 px-3.5 py-3 text-amber-100/35"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-full border border-dashed border-amber-300/25 text-xs font-bold">
                      {orderedPlayers.length + idx + 1}
                    </div>
                    <span className="text-xs font-semibold">Waiting for friend...</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Room Settings & Start */}
            <div className="flex flex-col justify-between gap-5 rounded-2xl border border-amber-300/20 bg-black/35 p-4">
              <div>
                <h2 className="mb-3 flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-amber-200">
                  <Settings2 className="h-4 w-4 text-amber-300" /> Screening Rules
                </h2>

                <div className="space-y-3">
                  <div>
                    <span className="mb-1.5 block text-xs font-bold text-white">Turn Timer</span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[0, 30, 45, 60].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          disabled={!isHost}
                          onClick={() => onUpdateSettings({ turnTimerSeconds: sec })}
                          className={`rounded-xl border py-1.5 text-[11px] font-bold transition ${
                            state.settings.turnTimerSeconds === sec
                              ? 'border-amber-300 bg-amber-400/25 text-amber-200'
                              : 'border-white/10 bg-black/35 text-amber-100/60 hover:bg-white/10'
                          } disabled:cursor-not-allowed`}
                        >
                          {sec === 0 ? 'Off' : `${sec}s`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-amber-300/20 bg-amber-500/10 p-3 text-[11px] leading-relaxed text-amber-100/80">
                    <strong className="text-amber-300">No-Hints Group Vote Mode:</strong> Cards show names only.
                    Play any card, type the matching movie in group chat, and pass if everyone gives 👍.
                    If someone votes 👎 wrong, you draw +1 penalty card!
                  </div>
                </div>
              </div>

              <div>
                {isHost ? (
                  <button
                    type="button"
                    disabled={!canStart || busy}
                    onClick={onStart}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 px-5 py-3.5 text-sm font-black uppercase tracking-wider text-stone-950 shadow-[0_12px_30px_rgba(245,196,81,0.35)] transition hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Play className="h-4 w-4 fill-stone-950" />
                    {canStart ? (busy ? 'Dealing Cards...' : 'Start Show') : 'Need 2+ Players'}
                  </button>
                ) : (
                  <div className="rounded-2xl border border-amber-300/25 bg-amber-400/10 px-4 py-3 text-center text-xs font-bold text-amber-200">
                    Waiting for host to start the show...
                  </div>
                )}
                {!isHost && (
                  <p className="mt-2 text-center text-[11px] text-amber-100/50">
                    Host controls screening rules &amp; start time.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
