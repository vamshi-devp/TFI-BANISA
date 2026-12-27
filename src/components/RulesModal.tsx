import { useMemo, useState } from 'react';
import { BookOpen, Film, Search, Sparkles, X } from 'lucide-react';
import {
  PERSONALITY_CARDS,
  getCardNeighbors,
  getDeckStats,
  getSharedMovies,
} from '../data';
import { CATEGORY_META, type CardCategory } from '../types/game';
import { CategoryIcon, CinemaCard } from './CinemaCard';

interface RulesModalProps {
  initialTab?: 'rules' | 'deck';
  onClose: () => void;
}

const CATEGORIES: Array<CardCategory | 'all'> = [
  'all',
  'hero',
  'heroine',
  'director',
  'music_director',
  'producer',
];

export function RulesModal({ initialTab = 'rules', onClose }: RulesModalProps) {
  const [tab, setTab] = useState<'rules' | 'deck'>(initialTab);
  const [category, setCategory] = useState<CardCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [selectedCardId, setSelectedCardId] = useState<string>('hero-prabhas');
  const stats = useMemo(() => getDeckStats(), []);

  const filteredCards = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PERSONALITY_CARDS.filter((c) => {
      if (category !== 'all' && c.category !== category) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.epithet.toLowerCase().includes(q) ||
        c.signatureFilm.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  const selectedCard = PERSONALITY_CARDS.find((c) => c.id === selectedCardId) ?? PERSONALITY_CARDS[0];
  const neighbors = useMemo(() => getCardNeighbors(selectedCard.id), [selectedCard.id]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="TFI Banisa Rules and 75-Card Deck"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-amber-400/40 bg-[#170A0E] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-400/20 bg-black/35 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
              {tab === 'rules' ? <BookOpen className="h-5 w-5" /> : <Film className="h-5 w-5" />}
            </div>
            <div>
              <h2 className="font-display text-2xl sm:text-3xl tracking-wide text-gold-foil leading-none">
                {tab === 'rules' ? 'HOW TO PLAY TFI BANISA' : `THE ${stats.totalCards}-CARD DECK`}
              </h2>
              <p className="text-[11px] text-amber-100/65">
                {stats.totalCards} Telugu legends • {stats.totalMovies} verified movies • {stats.totalPairs} valid combos
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-xl border border-amber-300/25 bg-black/40 p-1">
              <button
                type="button"
                onClick={() => setTab('rules')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  tab === 'rules' ? 'bg-amber-400 text-stone-950' : 'text-amber-100/75 hover:text-white'
                }`}
              >
                Rules
              </button>
              <button
                type="button"
                onClick={() => setTab('deck')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  tab === 'deck' ? 'bg-amber-400 text-stone-950' : 'text-amber-100/75 hover:text-white'
                }`}
              >
                Deck ({stats.totalCards})
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-amber-200/70 transition hover:bg-white/10 hover:text-white"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        {tab === 'rules' ? (
          <div className="space-y-5 overflow-y-auto p-5 sm:p-6">
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                {
                  step: '01',
                  title: '75 Name-Only Cinema Cards',
                  body: '15 Heroes, 15 Heroines, 15 Directors, 15 Music Directors, and 15 Producers. Every player starts with 5 cards — zero hints on the card!',
                },
                {
                  step: '02',
                  title: 'Claim the Movie in Group Chat',
                  body: 'On your turn, tap a card, type the matching Telugu movie name linking it to the top card, and hit Pass Movie to send it for group review!',
                },
                {
                  step: '03',
                  title: 'Everyone Votes 👍 or 👎',
                  body: 'If every other player gives 👍 Right, your card passes onto the pile! If anyone votes 👎 Wrong, you keep your card AND draw +1 penalty card.',
                },
                {
                  step: '04',
                  title: 'No Card? Draw 1 & Win!',
                  body: 'If you have no matching movie, tap "No Card • Draw 1" then Pass Turn. First player to clear their hand wins the trophy!',
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="rounded-2xl border border-amber-300/20 bg-white/[0.04] p-4"
                >
                  <span className="font-display text-3xl text-amber-400/80">{item.step}</span>
                  <h3 className="mt-1 text-base font-bold text-white">{item.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-amber-100/70">{item.body}</p>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-amber-300/20 bg-black/35 p-4">
              <h3 className="mb-3 flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-amber-300">
                <Sparkles className="h-4 w-4" /> 5 Card Categories (15 Each)
              </h3>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                {(['hero', 'heroine', 'director', 'music_director', 'producer'] as CardCategory[]).map((cat) => {
                  const meta = CATEGORY_META[cat];
                  return (
                    <div
                      key={cat}
                      className={`flex flex-col items-center rounded-xl border p-3 text-center bg-gradient-to-br ${meta.gradient} ${meta.borderColor}`}
                    >
                      <CategoryIcon category={cat} className="h-5 w-5 text-white" />
                      <span className="mt-1.5 text-xs font-bold text-white">{meta.label}</span>
                      <span className="font-telugu text-[10px] text-amber-100/80">{meta.teluguLabel}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-4 text-xs leading-relaxed text-emerald-100">
              <strong className="font-bold text-emerald-300">Fair Play Guarantee:</strong> Every move, turn order,
              card ownership, and movie combination is validated authoritatively before updating the table.
              In Supabase multiplayer mode, opponents can never peek at your hand or play out of turn.
            </div>
          </div>
        ) : (
          <div className="grid flex-1 gap-4 overflow-hidden p-4 sm:grid-cols-[1.3fr_1fr] sm:p-5">
            {/* Left: searchable grid */}
            <div className="flex min-h-0 flex-col gap-3">
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-amber-200/50" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search personality or film..."
                    className="w-full rounded-xl border border-amber-300/25 bg-black/40 py-2 pl-9 pr-3 text-sm text-white placeholder:text-amber-100/40 focus:border-amber-300 focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`flex-shrink-0 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wide transition ${
                      category === cat
                        ? 'bg-amber-400 text-stone-950'
                        : 'border border-amber-300/20 bg-white/5 text-amber-100/75 hover:bg-white/10'
                    }`}
                  >
                    {cat === 'all' ? 'All (75)' : CATEGORY_META[cat].label}
                  </button>
                ))}
              </div>
              <div className="flex-1 overflow-y-auto rounded-2xl border border-white/10 bg-black/25 p-3">
                <div className="grid grid-cols-3 justify-items-center gap-2.5 sm:grid-cols-4">
                  {filteredCards.map((card) => (
                    <CinemaCard
                      key={card.id}
                      card={card}
                      size="xs"
                      selected={selectedCard.id === card.id}
                      onClick={() => setSelectedCardId(card.id)}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Right: selected card connections */}
            <div className="flex min-h-0 flex-col overflow-y-auto rounded-2xl border border-amber-300/25 bg-black/35 p-4">
              <div className="flex items-center gap-3">
                <CinemaCard card={selectedCard} size="xs" />
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                    {CATEGORY_META[selectedCard.category].label} • #{selectedCard.number}
                  </span>
                  <h3 className="text-lg font-extrabold text-white leading-tight">{selectedCard.name}</h3>
                  <p className="text-xs text-amber-100/70">{selectedCard.epithet} • {selectedCard.era}</p>
                  <p className="mt-1 text-xs font-semibold text-amber-300">
                    {neighbors.length} valid card combos
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-1.5 overflow-y-auto pr-1">
                {neighbors.map((nb) => {
                  const shared = getSharedMovies(selectedCard.id, nb.id);
                  return (
                    <button
                      key={nb.id}
                      type="button"
                      onClick={() => setSelectedCardId(nb.id)}
                      className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-left transition hover:border-amber-300/50 hover:bg-amber-400/10"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-white">{nb.name}</div>
                        <div className="truncate text-[10px] text-amber-200/70">
                          {shared
                            .slice(0, 2)
                            .map((m) => `${m.title} (${m.year})`)
                            .join(' • ')}
                        </div>
                      </div>
                      <span className="flex-shrink-0 rounded-lg bg-black/50 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                        {shared.length}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
