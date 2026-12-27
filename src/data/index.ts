import { PERSONALITY_CARDS, CARD_BY_ID } from './cards';
import { TELUGU_MOVIES } from './movies';
import type { MovieRecord, PersonalityCard } from '../types/game';

export { PERSONALITY_CARDS, CARD_BY_ID, TELUGU_MOVIES };

export const MOVIE_BY_ID: Record<string, MovieRecord> = Object.fromEntries(
  TELUGU_MOVIES.map((m) => [m.id, m])
);

function pairKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

/**
 * Precomputed lookup: sorted pair key -> list of Telugu movies both personalities worked on.
 * Sorted newest/most iconic first so default picks feel fresh and recognizable.
 */
const PAIR_TO_MOVIES = new Map<string, MovieRecord[]>();

/** Adjacency set: cardId -> Set of valid partner cardIds */
const ADJACENCY = new Map<string, Set<string>>();

/** Movies per card for Deck Explorer */
const CARD_MOVIES = new Map<string, MovieRecord[]>();

for (const card of PERSONALITY_CARDS) {
  ADJACENCY.set(card.id, new Set());
  CARD_MOVIES.set(card.id, []);
}

for (const movie of TELUGU_MOVIES) {
  const uniqueCredits = Array.from(new Set(movie.credits)).filter((id) => CARD_BY_ID[id]);
  for (let i = 0; i < uniqueCredits.length; i++) {
    const a = uniqueCredits[i];
    CARD_MOVIES.get(a)?.push(movie);
    for (let j = i + 1; j < uniqueCredits.length; j++) {
      const b = uniqueCredits[j];
      const key = pairKey(a, b);
      const existing = PAIR_TO_MOVIES.get(key) ?? [];
      if (!existing.some((m) => m.id === movie.id)) {
        existing.push(movie);
        PAIR_TO_MOVIES.set(key, existing);
      }
      ADJACENCY.get(a)?.add(b);
      ADJACENCY.get(b)?.add(a);
    }
  }
}

for (const movies of PAIR_TO_MOVIES.values()) {
  movies.sort((x, y) => y.year - x.year);
}

for (const movies of CARD_MOVIES.values()) {
  movies.sort((x, y) => y.year - x.year);
}

export function getSharedMovies(cardA: string, cardB: string): MovieRecord[] {
  if (cardA === cardB) return [];
  return PAIR_TO_MOVIES.get(pairKey(cardA, cardB)) ?? [];
}

export function isValidMovieCombo(
  cardA: string,
  cardB: string,
  movieId?: string
): MovieRecord | null {
  const shared = getSharedMovies(cardA, cardB);
  if (shared.length === 0) return null;
  if (movieId) {
    return shared.find((m) => m.id === movieId) ?? null;
  }
  return shared[0];
}

export function getValidCardIdsFromHand(topCardId: string, hand: string[]): string[] {
  const neighbors = ADJACENCY.get(topCardId);
  if (!neighbors) return [];
  return hand.filter((cardId) => neighbors.has(cardId));
}

export function getCardNeighbors(cardId: string): PersonalityCard[] {
  const set = ADJACENCY.get(cardId);
  if (!set) return [];
  return Array.from(set)
    .map((id) => CARD_BY_ID[id])
    .filter(Boolean)
    .sort((a, b) => a.number - b.number);
}

export function getMoviesForCard(cardId: string): MovieRecord[] {
  return CARD_MOVIES.get(cardId) ?? [];
}

export function getDeckStats() {
  return {
    totalCards: PERSONALITY_CARDS.length,
    totalMovies: TELUGU_MOVIES.length,
    totalPairs: PAIR_TO_MOVIES.size,
  };
}
