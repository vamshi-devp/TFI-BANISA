export type CardCategory =
  | 'hero'
  | 'heroine'
  | 'director'
  | 'music_director'
  | 'producer';

export interface PersonalityCard {
  id: string;
  name: string;
  shortName: string;
  monogram: string;
  category: CardCategory;
  epithet: string;
  era: string;
  signatureFilm: string;
  accentColor: string;
  number: number; // 1..75 deck number
}

export interface MovieRecord {
  id: string;
  title: string;
  year: number;
  genre: string;
  tagline: string;
  credits: string[];
}

export interface MovieLink {
  movie: MovieRecord;
  cardA: string;
  cardB: string;
}

export type RoomStatus = 'waiting' | 'playing' | 'finished';

export type PlayMode = 'mock' | 'supabase';

export type ConnectionStatus = 'connected' | 'reconnecting' | 'offline';

export interface RoomSettings {
  soundEnabled: boolean;
  turnTimerSeconds: number; // 0 = untimed, 30, 45, 60
}

export interface PlayerPublic {
  id: string;
  name: string;
  avatarColor: string;
  avatarInitials: string;
  seatIndex: number;
  cardCount: number;
  isHost: boolean;
  isBot?: boolean;
  isOnline: boolean;
  calledBanisa: boolean;
  moviesLinkedCount: number;
  drawsCount: number;
  lastSeenAt: string;
}

export interface MoveLogEntry {
  id: string;
  type: 'play' | 'draw' | 'pass' | 'reject' | 'banisa' | 'start' | 'win' | 'system';
  playerId: string;
  playerName: string;
  cardId?: string;
  previousCardId?: string;
  movieId?: string;
  movieTitle?: string;
  movieYear?: number;
  timestamp: string;
  message: string;
}

export type ChatMessageType = 'chat' | 'claim' | 'vote_pass' | 'vote_fail' | 'system';

export interface ChatMessage {
  id: string;
  roomCode: string;
  playerId: string;
  playerName: string;
  avatarColor: string;
  message: string;
  type: ChatMessageType;
  cardId?: string;
  previousCardId?: string;
  createdAt: string;
}

export interface PendingMove {
  id: string;
  playerId: string;
  playerName: string;
  cardId: string;
  fromCardId: string;
  claimedMovie: string;
  approvals: string[];
  rejections: string[];
  createdAt: string;
}

export interface LastComboBanner {
  id: string;
  movieTitle: string;
  movieYear?: number;
  movieGenre?: string;
  fromCardId: string;
  toCardId: string;
  playerName: string;
}

export interface PublicGameState {
  roomCode: string;
  status: RoomStatus;
  hostId: string;
  settings: RoomSettings;
  players: PlayerPublic[];
  topCardId: string | null;
  previousTopCardId: string | null;
  drawPileCount: number;
  discardCount: number;
  currentTurnPlayerId: string | null;
  turnStartedAt: string | null;
  hasDrawnThisTurn: boolean;
  drawnCardId: string | null;
  pendingMove: PendingMove | null;
  moveVersion: number;
  winnerId: string | null;
  winningMovieTitle: string | null;
  winningMovieYear: number | null;
  lastCombo: LastComboBanner | null;
  logs: MoveLogEntry[];
  chat: ChatMessage[];
  updatedAt: string;
}

export interface ClientRoomSnapshot {
  state: PublicGameState;
  myPlayerId: string;
  myHand: string[];
  mode: PlayMode;
}

export interface SessionRecord {
  roomCode: string;
  playerId: string;
  playerName: string;
  sessionToken: string;
  mode: PlayMode;
}

export interface ActionResult {
  ok: boolean;
  error?: string;
  code?:
    | 'INVALID_MOVE'
    | 'NOT_YOUR_TURN'
    | 'CARD_NOT_IN_HAND'
    | 'STALE_STATE'
    | 'UNAUTHORIZED'
    | 'ROOM_FULL'
    | 'ROOM_NOT_FOUND'
    | 'ALREADY_STARTED'
    | 'NEED_MORE_PLAYERS'
    | 'NETWORK_ERROR'
    | 'UNKNOWN';
  snapshot?: ClientRoomSnapshot;
}

export const CATEGORY_META: Record<
  CardCategory,
  {
    label: string;
    shortLabel: string;
    teluguLabel: string;
    gradient: string;
    borderColor: string;
    badgeBg: string;
    badgeText: string;
    glowColor: string;
    solidColor: string;
  }
> = {
  hero: {
    label: 'Hero',
    shortLabel: 'HERO',
    teluguLabel: 'హీరో',
    gradient: 'from-amber-500 via-orange-600 to-amber-900',
    borderColor: 'border-amber-300/80',
    badgeBg: 'bg-amber-400',
    badgeText: 'text-amber-950',
    glowColor: 'shadow-amber-500/45',
    solidColor: '#E89B25',
  },
  heroine: {
    label: 'Heroine',
    shortLabel: 'HEROINE',
    teluguLabel: 'హీరోయిన్',
    gradient: 'from-pink-500 via-rose-600 to-fuchsia-950',
    borderColor: 'border-pink-300/80',
    badgeBg: 'bg-pink-300',
    badgeText: 'text-rose-950',
    glowColor: 'shadow-pink-500/45',
    solidColor: '#E04F8B',
  },
  director: {
    label: 'Director',
    shortLabel: 'DIRECTOR',
    teluguLabel: 'దర్శకుడు',
    gradient: 'from-red-500 via-red-700 to-stone-950',
    borderColor: 'border-red-300/80',
    badgeBg: 'bg-red-300',
    badgeText: 'text-red-950',
    glowColor: 'shadow-red-500/45',
    solidColor: '#E03E3E',
  },
  music_director: {
    label: 'Music Director',
    shortLabel: 'MUSIC',
    teluguLabel: 'సంగీతం',
    gradient: 'from-teal-400 via-teal-700 to-slate-950',
    borderColor: 'border-teal-200/80',
    badgeBg: 'bg-teal-300',
    badgeText: 'text-teal-950',
    glowColor: 'shadow-teal-400/45',
    solidColor: '#1AB8A8',
  },
  producer: {
    label: 'Producer',
    shortLabel: 'PRODUCER',
    teluguLabel: 'నిర్మాత',
    gradient: 'from-indigo-400 via-blue-700 to-slate-950',
    borderColor: 'border-indigo-200/80',
    badgeBg: 'bg-indigo-300',
    badgeText: 'text-indigo-950',
    glowColor: 'shadow-indigo-400/45',
    solidColor: '#5B7CFA',
  },
};

export const AVATAR_COLORS = [
  '#F59E0B',
  '#EC4899',
  '#14B8A6',
  '#6366F1',
  '#EF4444',
  '#84CC16',
];
