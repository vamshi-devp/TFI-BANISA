import { PERSONALITY_CARDS, CARD_BY_ID, getSharedMovies } from '../data';
import {
  AVATAR_COLORS,
  type ChatMessage,
  type MoveLogEntry,
  type PlayerPublic,
  type PublicGameState,
  type RoomSettings,
} from '../types/game';

export const CARDS_PER_PLAYER = 5;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;

export const DEFAULT_SETTINGS: RoomSettings = {
  soundEnabled: true,
  turnTimerSeconds: 45,
};

export interface InternalRoomState {
  state: PublicGameState;
  drawPile: string[];
  discardPile: string[];
  hands: Record<string, string[]>;
  tokens: Record<string, string>;
  drawnCardByPlayer: Record<string, string | null>;
}

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  }
  return code;
}

export function generateToken(): string {
  const arr = new Uint8Array(24);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;
}

export function generateId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createLog(
  type: MoveLogEntry['type'],
  playerId: string,
  playerName: string,
  message: string,
  extra?: Partial<MoveLogEntry>
): MoveLogEntry {
  return {
    id: generateId('log'),
    type,
    playerId,
    playerName,
    message,
    timestamp: new Date().toISOString(),
    ...extra,
  };
}

export function createChat(
  roomCode: string,
  playerId: string,
  playerName: string,
  avatarColor: string,
  message: string,
  type: ChatMessage['type'] = 'chat',
  extra?: Partial<ChatMessage>
): ChatMessage {
  return {
    id: generateId('chat'),
    roomCode,
    playerId,
    playerName,
    avatarColor,
    message,
    type,
    createdAt: new Date().toISOString(),
    ...extra,
  };
}

export function createPlayer(
  name: string,
  seatIndex: number,
  isHost: boolean,
  isBot = false
): PlayerPublic {
  return {
    id: generateId(isBot ? 'bot' : 'p'),
    name: name.trim().slice(0, 22) || `Fan ${seatIndex + 1}`,
    avatarColor: AVATAR_COLORS[seatIndex % AVATAR_COLORS.length],
    avatarInitials: getInitials(name),
    seatIndex,
    cardCount: 0,
    isHost,
    isBot,
    isOnline: true,
    calledBanisa: false,
    moviesLinkedCount: 0,
    drawsCount: 0,
    lastSeenAt: new Date().toISOString(),
  };
}

export function initializeMatch(room: InternalRoomState): InternalRoomState {
  const deck = shuffle(PERSONALITY_CARDS.map((c) => c.id));
  const hands: Record<string, string[]> = {};
  const drawnCardByPlayer: Record<string, string | null> = {};

  for (const player of room.state.players) {
    hands[player.id] = deck.splice(0, CARDS_PER_PLAYER);
    drawnCardByPlayer[player.id] = null;
  }

  const topCardId = deck.shift() ?? PERSONALITY_CARDS[0].id;
  const starter = room.state.players[0];
  const now = new Date().toISOString();
  const topName = CARD_BY_ID[topCardId]?.name ?? topCardId;

  const updatedPlayers: PlayerPublic[] = room.state.players.map((p) => ({
    ...p,
    cardCount: hands[p.id].length,
    calledBanisa: false,
    moviesLinkedCount: 0,
    drawsCount: 0,
    lastSeenAt: now,
  }));

  return {
    ...room,
    drawPile: deck,
    discardPile: [topCardId],
    hands,
    drawnCardByPlayer,
    state: {
      ...room.state,
      status: 'playing',
      players: updatedPlayers,
      topCardId,
      previousTopCardId: null,
      drawPileCount: deck.length,
      discardCount: 1,
      currentTurnPlayerId: starter.id,
      turnStartedAt: now,
      hasDrawnThisTurn: false,
      drawnCardId: null,
      pendingMove: null,
      moveVersion: room.state.moveVersion + 1,
      winnerId: null,
      winningMovieTitle: null,
      winningMovieYear: null,
      lastCombo: null,
      logs: [
        createLog(
          'start',
          starter.id,
          starter.name,
          `Showtime! Opening card: ${topName}. ${starter.name} goes first!`,
          { cardId: topCardId }
        ),
      ],
      chat: [
        createChat(
          room.state.roomCode,
          'system',
          'Dealer',
          '#F5C451',
          `Match started! Opening card: ${topName}. Pick a card, type the matching movie, and wait for everyone's 👍!`,
          'system'
        ),
      ],
      updatedAt: now,
    },
  };
}

export function getNextPlayerId(players: PlayerPublic[], currentId: string): string {
  const ordered = [...players].sort((a, b) => a.seatIndex - b.seatIndex);
  const idx = ordered.findIndex((p) => p.id === currentId);
  const next = ordered[(idx + 1) % ordered.length];
  return next.id;
}

function drawOneFromDeck(room: InternalRoomState): {
  cardId: string | null;
  drawPile: string[];
  discardPile: string[];
  reshuffled: boolean;
} {
  let drawPile = [...room.drawPile];
  let discardPile = [...room.discardPile];
  let reshuffled = false;

  if (drawPile.length === 0) {
    if (discardPile.length <= 1) {
      return { cardId: null, drawPile, discardPile, reshuffled: false };
    }
    const top = discardPile[discardPile.length - 1];
    drawPile = shuffle(discardPile.slice(0, -1));
    discardPile = [top];
    reshuffled = true;
  }

  const cardId = drawPile.shift() ?? null;
  return { cardId, drawPile, discardPile, reshuffled };
}

export function applyAddChat(
  room: InternalRoomState,
  playerId: string,
  message: string
): InternalRoomState {
  const trimmed = message.trim().slice(0, 140);
  if (!trimmed) return room;
  const player = room.state.players.find((p) => p.id === playerId);
  if (!player) return room;
  const now = new Date().toISOString();
  const nextChat = [
    ...room.state.chat,
    createChat(room.state.roomCode, player.id, player.name, player.avatarColor, trimmed, 'chat'),
  ].slice(-120);

  return {
    ...room,
    state: {
      ...room.state,
      chat: nextChat,
      moveVersion: room.state.moveVersion + 1,
      updatedAt: now,
    },
  };
}

/**
 * Submit a card + claimed movie name for group thumbs-up / thumbs-down voting.
 * Does NOT auto-reject — the table decides whether the movie is right or wrong!
 */
export function applySubmitMove(
  room: InternalRoomState,
  playerId: string,
  cardId: string,
  claimedMovie: string
): {
  room?: InternalRoomState;
  error?: string;
  code?: 'INVALID_MOVE' | 'NOT_YOUR_TURN' | 'CARD_NOT_IN_HAND';
} {
  const { state } = room;
  if (state.status !== 'playing') {
    return { error: 'Game is not active right now.', code: 'INVALID_MOVE' };
  }
  if (state.pendingMove) {
    return { error: 'Wait for everyone to finish voting on the current movie!', code: 'INVALID_MOVE' };
  }
  if (state.currentTurnPlayerId !== playerId) {
    return { error: 'Wait your turn, Boss!', code: 'NOT_YOUR_TURN' };
  }
  const hand = room.hands[playerId] ?? [];
  if (!hand.includes(cardId)) {
    return { error: 'That card is not in your hand.', code: 'CARD_NOT_IN_HAND' };
  }
  if (!state.topCardId) {
    return { error: 'Missing top card on table.', code: 'INVALID_MOVE' };
  }
  const movieText = claimedMovie.trim().slice(0, 80);
  if (!movieText) {
    return { error: 'Type the matching movie name first!', code: 'INVALID_MOVE' };
  }

  const player = state.players.find((p) => p.id === playerId)!;
  const fromName = CARD_BY_ID[state.topCardId]?.shortName ?? state.topCardId;
  const toName = CARD_BY_ID[cardId]?.shortName ?? cardId;
  const now = new Date().toISOString();

  const pendingMove = {
    id: generateId('mv'),
    playerId,
    playerName: player.name,
    cardId,
    fromCardId: state.topCardId,
    claimedMovie: movieText,
    approvals: [] as string[],
    rejections: [] as string[],
    createdAt: now,
  };

  const chat = [
    ...state.chat,
    createChat(
      state.roomCode,
      playerId,
      player.name,
      player.avatarColor,
      `${fromName} × ${toName} → "${movieText}"`,
      'claim',
      { cardId, previousCardId: state.topCardId }
    ),
  ].slice(-120);

  return {
    room: {
      ...room,
      state: {
        ...state,
        pendingMove,
        moveVersion: state.moveVersion + 1,
        chat,
        updatedAt: now,
      },
    },
  };
}

/**
 * Vote 👍 (approve = true) or 👎 (approve = false) on the active pendingMove.
 * - If ALL other players give 👍 → card is placed on top of the pile & turn advances (or player wins!).
 * - If ANY player gives 👎 → card stays in claimant's hand, claimant DRAWS +1 penalty card, turn advances!
 */
export function applyVoteMove(
  room: InternalRoomState,
  voterId: string,
  approve: boolean
): {
  room?: InternalRoomState;
  error?: string;
  outcome?: 'pending' | 'passed' | 'rejected';
  code?: 'INVALID_MOVE';
} {
  const { state } = room;
  const pending = state.pendingMove;
  if (state.status !== 'playing' || !pending) {
    return { error: 'No movie claim is waiting for votes.', code: 'INVALID_MOVE' };
  }
  if (pending.playerId === voterId) {
    return { error: "You can't vote on your own movie claim!", code: 'INVALID_MOVE' };
  }
  const voter = state.players.find((p) => p.id === voterId);
  if (!voter) {
    return { error: 'Voter not found in room.', code: 'INVALID_MOVE' };
  }
  if (pending.approvals.includes(voterId) || pending.rejections.includes(voterId)) {
    return { error: 'You already voted on this movie.', code: 'INVALID_MOVE' };
  }

  const now = new Date().toISOString();
  const claimant = state.players.find((p) => p.id === pending.playerId)!;
  const otherIds = state.players.filter((p) => p.id !== pending.playerId).map((p) => p.id);
  const approvals = approve ? [...pending.approvals, voterId] : [...pending.approvals];
  const rejections = !approve ? [...pending.rejections, voterId] : [...pending.rejections];

  const cardName = CARD_BY_ID[pending.cardId]?.name ?? pending.cardId;

  // Case 1: ANY thumbs down -> REJECTED + claimant draws 1 penalty card!
  if (!approve) {
    const drawRes = drawOneFromDeck(room);
    const oldHand = room.hands[claimant.id] ?? [];
    const newHand = drawRes.cardId ? [...oldHand, drawRes.cardId] : [...oldHand];
    const nextPlayerId = getNextPlayerId(state.players, claimant.id);

    const updatedPlayers = state.players.map((p) =>
      p.id === claimant.id
        ? {
            ...p,
            cardCount: newHand.length,
            drawsCount: p.drawsCount + (drawRes.cardId ? 1 : 0),
            calledBanisa: false,
            lastSeenAt: now,
          }
        : p
    );

    const failText = drawRes.cardId
      ? `👎 ${voter.name} rejected "${pending.claimedMovie}"! ${claimant.name} drew +1 penalty card from the deck.`
      : `👎 ${voter.name} rejected "${pending.claimedMovie}"! Turn passes to next player.`;

    const logs = [
      ...state.logs,
      createLog('reject', claimant.id, claimant.name, failText, {
        cardId: pending.cardId,
        movieTitle: pending.claimedMovie,
      }),
    ].slice(-60);

    const chat = [
      ...state.chat,
      createChat(state.roomCode, 'system', 'Referee', '#EF4444', failText, 'vote_fail'),
    ].slice(-120);

    return {
      outcome: 'rejected',
      room: {
        ...room,
        drawPile: drawRes.drawPile,
        discardPile: drawRes.discardPile,
        hands: { ...room.hands, [claimant.id]: newHand },
        drawnCardByPlayer: { ...room.drawnCardByPlayer, [claimant.id]: null },
        state: {
          ...state,
          players: updatedPlayers,
          drawPileCount: drawRes.drawPile.length,
          discardCount: drawRes.discardPile.length,
          currentTurnPlayerId: nextPlayerId,
          turnStartedAt: now,
          hasDrawnThisTurn: false,
          drawnCardId: null,
          pendingMove: null,
          moveVersion: state.moveVersion + 1,
          logs,
          chat,
          updatedAt: now,
        },
      },
    };
  }

  // Case 2: ALL other players approved -> PASSED!
  const allApproved = otherIds.every((id) => approvals.includes(id));
  if (allApproved) {
    const oldHand = room.hands[claimant.id] ?? [];
    const newHand = oldHand.filter((id) => id !== pending.cardId);
    const newDiscard = [...room.discardPile, pending.cardId];
    const isWin = newHand.length === 0;
    const nextPlayerId = isWin ? null : getNextPlayerId(state.players, claimant.id);

    const updatedPlayers = state.players.map((p) =>
      p.id === claimant.id
        ? {
            ...p,
            cardCount: newHand.length,
            moviesLinkedCount: p.moviesLinkedCount + 1,
            calledBanisa: newHand.length === 1 ? p.calledBanisa : false,
            lastSeenAt: now,
          }
        : p
    );

    const passMsg = `👍 Passed! Everyone approved "${pending.claimedMovie}" — ${claimant.name} played ${cardName}!`;
    const logs = [
      ...state.logs,
      createLog('play', claimant.id, claimant.name, passMsg, {
        cardId: pending.cardId,
        previousCardId: pending.fromCardId,
        movieTitle: pending.claimedMovie,
      }),
    ];

    if (newHand.length === 1) {
      logs.push(
        createLog('banisa', claimant.id, claimant.name, `${claimant.name} is on 1 card — BANISA alert!`)
      );
    }

    if (isWin) {
      logs.push(
        createLog(
          'win',
          claimant.id,
          claimant.name,
          `BLOCKBUSTER! ${claimant.name} won with "${pending.claimedMovie}"!`,
          { movieTitle: pending.claimedMovie }
        )
      );
    }

    const chat = [
      ...state.chat,
      createChat(state.roomCode, 'system', 'Referee', '#10B981', passMsg, 'vote_pass'),
    ].slice(-120);

    return {
      outcome: 'passed',
      room: {
        ...room,
        hands: { ...room.hands, [claimant.id]: newHand },
        discardPile: newDiscard,
        drawnCardByPlayer: { ...room.drawnCardByPlayer, [claimant.id]: null },
        state: {
          ...state,
          status: isWin ? 'finished' : 'playing',
          players: updatedPlayers,
          previousTopCardId: pending.fromCardId,
          topCardId: pending.cardId,
          discardCount: newDiscard.length,
          currentTurnPlayerId: nextPlayerId,
          turnStartedAt: now,
          hasDrawnThisTurn: false,
          drawnCardId: null,
          pendingMove: null,
          moveVersion: state.moveVersion + 1,
          winnerId: isWin ? claimant.id : null,
          winningMovieTitle: isWin ? pending.claimedMovie : null,
          winningMovieYear: null,
          lastCombo: {
            id: generateId('combo'),
            movieTitle: pending.claimedMovie,
            fromCardId: pending.fromCardId,
            toCardId: pending.cardId,
            playerName: claimant.name,
          },
          logs: logs.slice(-60),
          chat,
          updatedAt: now,
        },
      },
    };
  }

  // Case 3: Still waiting for remaining votes
  return {
    outcome: 'pending',
    room: {
      ...room,
      state: {
        ...state,
        pendingMove: { ...pending, approvals, rejections },
        moveVersion: state.moveVersion + 1,
        updatedAt: now,
      },
    },
  };
}

export function applyDrawCard(
  room: InternalRoomState,
  playerId: string
): { room?: InternalRoomState; error?: string; code?: 'INVALID_MOVE' | 'NOT_YOUR_TURN' } {
  const { state } = room;
  if (state.status !== 'playing') {
    return { error: 'Game is not active.', code: 'INVALID_MOVE' };
  }
  if (state.pendingMove) {
    return { error: 'Finish voting on the current movie claim first!', code: 'INVALID_MOVE' };
  }
  if (state.currentTurnPlayerId !== playerId) {
    return { error: 'Not your turn to draw.', code: 'NOT_YOUR_TURN' };
  }
  if (state.hasDrawnThisTurn) {
    return { error: 'You already drew a card — play a claim or pass!', code: 'INVALID_MOVE' };
  }

  const player = state.players.find((p) => p.id === playerId)!;
  const drawRes = drawOneFromDeck(room);
  const now = new Date().toISOString();
  const logs = [...state.logs];

  if (drawRes.reshuffled) {
    logs.push(createLog('system', 'system', 'Dealer', 'Discard reel reshuffled into the draw pile!'));
  }

  if (!drawRes.cardId) {
    const nextId = getNextPlayerId(state.players, playerId);
    logs.push(createLog('pass', playerId, player.name, `Deck empty — ${player.name} passes.`));
    return {
      room: {
        ...room,
        state: {
          ...state,
          currentTurnPlayerId: nextId,
          turnStartedAt: now,
          hasDrawnThisTurn: false,
          drawnCardId: null,
          moveVersion: state.moveVersion + 1,
          logs: logs.slice(-60),
          updatedAt: now,
        },
      },
    };
  }

  const newHand = [...(room.hands[playerId] ?? []), drawRes.cardId];
  const updatedPlayers = state.players.map((p) =>
    p.id === playerId
      ? {
          ...p,
          cardCount: newHand.length,
          drawsCount: p.drawsCount + 1,
          calledBanisa: false,
          lastSeenAt: now,
        }
      : p
  );

  logs.push(createLog('draw', playerId, player.name, `${player.name} drew a card from the deck.`));

  return {
    room: {
      ...room,
      drawPile: drawRes.drawPile,
      discardPile: drawRes.discardPile,
      hands: { ...room.hands, [playerId]: newHand },
      drawnCardByPlayer: { ...room.drawnCardByPlayer, [playerId]: drawRes.cardId },
      state: {
        ...state,
        players: updatedPlayers,
        drawPileCount: drawRes.drawPile.length,
        discardCount: drawRes.discardPile.length,
        hasDrawnThisTurn: true,
        drawnCardId: null,
        moveVersion: state.moveVersion + 1,
        logs: logs.slice(-60),
        updatedAt: now,
      },
    },
  };
}

export function applyPassTurn(
  room: InternalRoomState,
  playerId: string
): { room?: InternalRoomState; error?: string; code?: 'INVALID_MOVE' | 'NOT_YOUR_TURN' } {
  const { state } = room;
  if (state.status !== 'playing') {
    return { error: 'Game is not active.', code: 'INVALID_MOVE' };
  }
  if (state.pendingMove) {
    return { error: 'Finish voting first!', code: 'INVALID_MOVE' };
  }
  if (state.currentTurnPlayerId !== playerId) {
    return { error: 'Not your turn to pass.', code: 'NOT_YOUR_TURN' };
  }
  if (!state.hasDrawnThisTurn) {
    return { error: 'No matching card? Tap "No Card • Draw 1" first!', code: 'INVALID_MOVE' };
  }

  const player = state.players.find((p) => p.id === playerId)!;
  const nextId = getNextPlayerId(state.players, playerId);
  const now = new Date().toISOString();

  return {
    room: {
      ...room,
      drawnCardByPlayer: { ...room.drawnCardByPlayer, [playerId]: null },
      state: {
        ...state,
        currentTurnPlayerId: nextId,
        turnStartedAt: now,
        hasDrawnThisTurn: false,
        drawnCardId: null,
        moveVersion: state.moveVersion + 1,
        logs: [
          ...state.logs,
          createLog('pass', playerId, player.name, `${player.name} passed the turn.`),
        ].slice(-60),
        updatedAt: now,
      },
    },
  };
}

export function applyCallBanisa(room: InternalRoomState, playerId: string): InternalRoomState {
  const player = room.state.players.find((p) => p.id === playerId);
  if (!player) return room;
  const hand = room.hands[playerId] ?? [];
  if (hand.length !== 1) return room;
  const now = new Date().toISOString();
  return {
    ...room,
    state: {
      ...room.state,
      players: room.state.players.map((p) =>
        p.id === playerId ? { ...p, calledBanisa: true, lastSeenAt: now } : p
      ),
      moveVersion: room.state.moveVersion + 1,
      logs: [
        ...room.state.logs,
        createLog('banisa', playerId, player.name, `${player.name} shouted "BANISA!" — 1 card left!`),
      ].slice(-60),
      chat: [
        ...room.state.chat,
        createChat(
          room.state.roomCode,
          'system',
          'BANISA',
          '#F5C451',
          `🔥 ${player.name} shouted "BANISA!" — 1 card left!`,
          'claim'
        ),
      ].slice(-120),
      updatedAt: now,
    },
  };
}

/** Smart bot move selection */
export function pickBotCard(
  room: InternalRoomState,
  botId: string
): { cardId: string; movieTitle: string } | null {
  const top = room.state.topCardId;
  if (!top) return null;
  const hand = room.hands[botId] ?? [];
  const candidates: Array<{ cardId: string; movieTitle: string; year: number }> = [];
  for (const cid of hand) {
    const shared = getSharedMovies(top, cid);
    if (shared.length > 0) {
      candidates.push({ cardId: cid, movieTitle: shared[0].title, year: shared[0].year });
    }
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.year - a.year);
  return { cardId: candidates[0].cardId, movieTitle: candidates[0].movieTitle };
}

/** Normalize movie title for forgiving bot thumbs-up/thumbs-down verification */
function normalizeTitle(s: string): string {
  return s
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9]/g, '');
}

const KNOWN_ALIASES: Record<string, string[]> = {
  rrr: ['rrr'],
  svsc: ['seethammavakitlosirimallechettu'],
  dj: ['duvvadajagannadham'],
  avpl: ['alavaikunthapurramuloo'],
  mca: ['middleclassabbayi'],
  ad: ['attarintikidaredi'],
  cgtr: ['cameramangangathorambabu'],
  ymc: ['yemaayachesave'],
  sss: ['sahasamswasagasagipo'],
  vsr: ['veerasimhareddy'],
  ban: ['bharataneenu', 'bharatanenenu'],
  jg: ['janathagarage'],
  bb: ['baahubali'],
  bb1: ['baahubalithebeginning'],
  bb2: ['baahubali2theconclusion'],
  slne: ['sarileruneekevvaru'],
  svp: ['sarkaruvaaripaata'],
  gk: ['gunturkaaram'],
  kvpg: ['krishnagaadiveerapremagaadha'],
  vvv: ['vinayavidheyarama'],
  vvr: ['vinayavidheyarama'],
  nn: ['nuvvunaakunachav'],
};

export function botEvaluatesClaim(fromCardId: string, toCardId: string, claimedMovie: string): boolean {
  const shared = getSharedMovies(fromCardId, toCardId);
  if (shared.length === 0) return false;
  const guess = normalizeTitle(claimedMovie);
  if (guess.length < 2) return false;

  const aliasTargets = KNOWN_ALIASES[guess] ?? [];

  for (const m of shared) {
    const target = normalizeTitle(m.title);
    if (
      target === guess ||
      target.includes(guess) ||
      guess.includes(target) ||
      aliasTargets.some((a) => target.includes(a))
    ) {
      return true;
    }
  }
  return false;
}
