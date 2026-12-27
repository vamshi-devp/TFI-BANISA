import { useState } from 'react';
import {
  BookOpen,
  Bot,
  Clapperboard,
  Film,
  Globe,
  Layers,
  Play,
  Sparkles,
  Users,
} from 'lucide-react';
import { CARD_BY_ID, getDeckStats } from '../data';
import { isSupabaseConfigured } from '../lib/supabase';
import type { PlayMode } from '../types/game';
import { CinemaCard } from './CinemaCard';

interface LobbyScreenProps {
  initialName: string;
  initialJoinCode: string;
  mode: PlayMode;
  busy: boolean;
  error: string | null;
  onModeChange: (mode: PlayMode) => void;
  onCreateRoom: (name: string, botCount: number) => void;
  onJoinRoom: (name: string, roomCode: string) => void;
  onOpenRules: (tab: 'rules' | 'deck') => void;
}

export function LobbyScreen({
  initialName,
  initialJoinCode,
  mode,
  busy,
  error,
  onModeChange,
  onCreateRoom,
  onJoinRoom,
  onOpenRules,
}: LobbyScreenProps) {
  const [name, setName] = useState(initialName);
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [botCount, setBotCount] = useState(2);
  const [tab, setTab] = useState<'create' | 'join'>(initialJoinCode ? 'join' : 'create');
  const stats = getDeckStats();

  const heroCard = CARD_BY_ID['hero-prabhas'];
  const dirCard = CARD_BY_ID['dir-rajamouli'];
  const musCard = CARD_BY_ID['mus-dsp'];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    if (tab === 'create') {
      onCreateRoom(cleanName, mode === 'mock' ? botCount : 0);
    } else {
      onJoinRoom(cleanName, joinCode.trim().toUpperCase());
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center px-4 py-8 sm:px-6 lg:py-12">
      {/* Decorative top marquee ribbon */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-1 bg-gradient-to-r from-transparent via-amber-400/70 to-transparent" />

      <div className="w-full max-w-5xl">
        {/* Top utility nav */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-300/60 bg-gradient-to-br from-amber-500/25 to-rose-900/50 shadow-lg">
              <Clapperboard className="h-5 w-5 text-amber-300" />
            </div>
            <div>
              <span className="block font-display text-xl tracking-[0.14em] text-gold-foil leading-none">
                TFI BANISA
              </span>
              <span className="font-telugu text-[10px] text-amber-200/70">టీఎఫ్ఐ బానిస</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenRules('deck')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/25 bg-white/[0.04] px-3 py-2 text-xs font-bold text-amber-100 transition hover:border-amber-300/60 hover:bg-amber-400/10"
            >
              <Layers className="h-3.5 w-3.5 text-amber-300" />
              <span>75 Cards</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenRules('rules')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/25 bg-white/[0.04] px-3 py-2 text-xs font-bold text-amber-100 transition hover:border-amber-300/60 hover:bg-amber-400/10"
            >
              <BookOpen className="h-3.5 w-3.5 text-amber-300" />
              <span>How to Play</span>
            </button>
          </div>
        </div>

        {/* Main hero + room card split */}
        <div className="grid items-center gap-8 lg:grid-cols-[1.1fr_0.95fr] lg:gap-12">
          {/* Left: Cinema Marquee Hero */}
          <div className="text-center lg:text-left">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/35 bg-amber-400/10 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-widest text-amber-200">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              UNO-Inspired Telugu Cinema Party Game
            </div>

            <h1 className="mt-4 font-display text-6xl tracking-[0.06em] text-gold-foil leading-[0.9] sm:text-7xl lg:text-8xl">
              TFI BANISA
            </h1>

            <p className="mt-3 max-w-xl text-sm leading-relaxed text-amber-50/75 sm:text-base lg:mx-0 mx-auto">
              Chain <strong className="text-amber-200">Heroes, Heroines, Directors, Music Directors &amp; Producers</strong> through
              real Telugu blockbusters. Play with 2–6 friends in real time. First to clear their hand wins the crown!
            </p>

            {/* Quick stats strip */}
            <div className="mt-5 flex flex-wrap justify-center gap-2.5 lg:justify-start">
              {[
                { label: `${stats.totalCards} Cards`, icon: Layers },
                { label: `${stats.totalMovies}+ Movies`, icon: Film },
                { label: '2–6 Players', icon: Users },
              ].map((item) => (
                <div
                  key={item.label}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/20 bg-black/35 px-3 py-1.5 text-xs font-semibold text-amber-100/90"
                >
                  <item.icon className="h-3.5 w-3.5 text-amber-300" />
                  {item.label}
                </div>
              ))}
            </div>

            {/* Decorative fanned collectible cards */}
            <div className="relative mt-8 hidden h-[215px] items-center justify-center sm:flex lg:justify-start">
              {dirCard && (
                <div className="animate-float-slow -rotate-12 -mr-10 translate-y-2 opacity-95" style={{ animationDelay: '0.2s' }}>
                  <CinemaCard card={dirCard} size="md" />
                </div>
              )}
              {heroCard && (
                <div className="animate-float-slow z-10 -translate-y-2 shadow-2xl" style={{ animationDelay: '0s' }}>
                  <CinemaCard card={heroCard} size="md" />
                </div>
              )}
              {musCard && (
                <div className="animate-float-slow rotate-12 -ml-10 translate-y-2 opacity-95" style={{ animationDelay: '0.5s' }}>
                  <CinemaCard card={musCard} size="md" />
                </div>
              )}
            </div>
          </div>

          {/* Right: Create / Join Room Panel */}
          <div className="relative overflow-hidden rounded-3xl border border-amber-400/40 bg-[#190B10]/90 p-5 shadow-[0_24px_80px_rgba(0,0,0,0.75)] backdrop-blur-xl sm:p-7">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/80 to-transparent" />

            {/* Mode switcher */}
            <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-2xl border border-amber-300/20 bg-black/45 p-1">
              <button
                type="button"
                onClick={() => onModeChange('mock')}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                  mode === 'mock'
                    ? 'bg-gradient-to-r from-amber-400 to-orange-400 text-stone-950 shadow'
                    : 'text-amber-100/70 hover:text-white'
                }`}
              >
                <Bot className="h-3.5 w-3.5" />
                Practice / Bots
              </button>
              <button
                type="button"
                onClick={() => onModeChange('supabase')}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                  mode === 'supabase'
                    ? 'bg-gradient-to-r from-emerald-400 to-teal-400 text-stone-950 shadow'
                    : 'text-amber-100/70 hover:text-white'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                Online Rooms
              </button>
            </div>

            {mode === 'supabase' && !isSupabaseConfigured && (
              <div className="mb-4 rounded-2xl border border-amber-400/40 bg-amber-500/12 px-3.5 py-2.5 text-[11px] leading-relaxed text-amber-100">
                <strong className="text-amber-300">Supabase keys not set yet.</strong> Add{' '}
                <code className="rounded bg-black/50 px-1 py-0.5 text-amber-200">VITE_SUPABASE_URL</code> and{' '}
                <code className="rounded bg-black/50 px-1 py-0.5 text-amber-200">VITE_SUPABASE_ANON_KEY</code>{' '}
                to <code className="rounded bg-black/50 px-1 py-0.5 text-amber-200">.env.local</code> and run{' '}
                <code className="rounded bg-black/50 px-1 py-0.5 text-amber-200">supabase/schema.sql</code> +{' '}
                <code className="rounded bg-black/50 px-1 py-0.5 text-amber-200">seed.sql</code>. Meanwhile, try{' '}
                <button
                  type="button"
                  onClick={() => onModeChange('mock')}
                  className="font-bold underline text-amber-300 hover:text-white"
                >
                  Practice / Bots mode
                </button>!
              </div>
            )}

            {/* Create vs Join Tabs */}
            <div className="mb-5 flex border-b border-amber-300/20">
              <button
                type="button"
                onClick={() => setTab('create')}
                className={`flex-1 pb-2.5 text-sm font-bold transition border-b-2 ${
                  tab === 'create'
                    ? 'border-amber-300 text-amber-200'
                    : 'border-transparent text-amber-100/50 hover:text-amber-100/80'
                }`}
              >
                Create Room
              </button>
              <button
                type="button"
                onClick={() => setTab('join')}
                className={`flex-1 pb-2.5 text-sm font-bold transition border-b-2 ${
                  tab === 'join'
                    ? 'border-amber-300 text-amber-200'
                    : 'border-transparent text-amber-100/50 hover:text-amber-100/80'
                }`}
              >
                Join with Code
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="player-name" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-amber-200/85">
                  Your Screen Name
                </label>
                <input
                  id="player-name"
                  type="text"
                  maxLength={22}
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., RebelFan, MassBabu..."
                  className="w-full rounded-2xl border border-amber-300/25 bg-black/45 px-4 py-3 text-sm font-semibold text-white placeholder:text-amber-100/35 focus:border-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-400/25"
                />
              </div>

              {tab === 'join' ? (
                <div>
                  <label htmlFor="room-code" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-amber-200/85">
                    6-Character Room Code
                  </label>
                  <input
                    id="room-code"
                    type="text"
                    maxLength={6}
                    required
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                    placeholder="RRR789"
                    className="w-full rounded-2xl border border-amber-300/25 bg-black/45 px-4 py-3 text-center font-mono text-xl font-extrabold tracking-[0.28em] text-amber-200 placeholder:text-amber-100/25 focus:border-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-400/25"
                  />
                </div>
              ) : mode === 'mock' ? (
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-amber-200/85">
                    TFI Bot Opponents ({botCount + 1} Total Players)
                  </label>
                  <div className="grid grid-cols-5 gap-2">
                    {[1, 2, 3, 4, 5].map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setBotCount(cnt)}
                        className={`rounded-xl border py-2 text-sm font-extrabold transition ${
                          botCount === cnt
                            ? 'border-amber-300 bg-amber-400/25 text-amber-200 shadow-inner'
                            : 'border-amber-300/15 bg-black/35 text-amber-100/65 hover:bg-white/10'
                        }`}
                      >
                        {cnt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="rounded-2xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-xs text-amber-100/70">
                  A unique 6-character private code &amp; shareable link will be generated for up to <strong className="text-white">6 friends</strong>.
                </p>
              )}

              {error && (
                <div className="rounded-2xl border border-red-400/45 bg-red-950/60 px-3.5 py-2.5 text-xs font-semibold text-red-200">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={
                  busy ||
                  !name.trim() ||
                  (tab === 'join' && joinCode.trim().length < 4) ||
                  (mode === 'supabase' && !isSupabaseConfigured)
                }
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 px-5 py-3.5 text-sm font-black uppercase tracking-wider text-stone-950 shadow-[0_12px_30px_rgba(245,196,81,0.35)] transition hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Play className="h-4 w-4 fill-stone-950" />
                {busy
                  ? 'Opening Theatre...'
                  : tab === 'create'
                    ? mode === 'mock'
                      ? 'Open Practice Room'
                      : 'Create Private Room'
                    : 'Enter Room'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
