import {
  DEFAULT_SETTINGS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  applyAddChat,
  applyCallBanisa,
  applyDrawCard,
  applyPassTurn,
  applySubmitMove,
  applyVoteMove,
  botEvaluatesClaim,
  createLog,
  createPlayer,
  generateRoomCode,
  generateToken,
  initializeMatch,
  pickBotCard,
  type InternalRoomState,
} from './engine';
import { getMockRoomsKey } from './storage';
import { getSupabaseClient, isSupabaseConfigured } from './supabase';
import type {
  ActionResult,
  ChatMessage,
  ClientRoomSnapshot,
  ConnectionStatus,
  PlayMode,
  PublicGameState,
  RoomSettings,
  SessionRecord,
} from '../types/game';
import type { RealtimeChannel } from '@supabase/supabase-js';

const BOT_NAMES = ['Brahmanandam Bot', 'Chitti AI', 'Pushpa Bot', 'Devasena AI', 'Baahubali Bot'];

export interface RoomSubscriptionCallbacks {
  onSnapshot: (snapshot: ClientRoomSnapshot) => void;
  onConnectionChange: (status: ConnectionStatus) => void;
  onBanisaBurst?: (playerName: string) => void;
  onError?: (message: string) => void;
}

function readMockRooms(): Record<string, InternalRoomState> {
  try {
    const raw = localStorage.getItem(getMockRoomsKey());
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, InternalRoomState>;
  } catch {
    return {};
  }
}

function writeMockRooms(rooms: Record<string, InternalRoomState>) {
  try {
    localStorage.setItem(getMockRoomsKey(), JSON.stringify(rooms));
  } catch {
    // ignore quota issues
  }
}

class LocalMockRoomService {
  private callbacks: RoomSubscriptionCallbacks | null = null;
  private activeSession: SessionRecord | null = null;
  private botTimer: number | null = null;
  private simulatedOffline = false;

  private toSnapshot(room: InternalRoomState, playerId: string): ClientRoomSnapshot {
    const drawnForMe =
      room.state.currentTurnPlayerId === playerId ? room.drawnCardByPlayer[playerId] ?? null : null;
    return {
      mode: 'mock',
      myPlayerId: playerId,
      myHand: [...(room.hands[playerId] ?? [])],
      state: {
        ...room.state,
        chat: room.state.chat ?? [],
        pendingMove: room.state.pendingMove ?? null,
        drawnCardId: drawnForMe,
      },
    };
  }

  private emit(room: InternalRoomState) {
    if (!this.callbacks || !this.activeSession) return;
    if (this.simulatedOffline) return;
    this.callbacks.onSnapshot(this.toSnapshot(room, this.activeSession.playerId));
  }

  private scheduleBotStep(room: InternalRoomState) {
    if (this.botTimer) {
      window.clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (room.state.status !== 'playing') return;

    const code = room.state.roomCode;

    // 1. If there is a pendingMove waiting for votes, let any unvoted bot vote!
    if (room.state.pendingMove) {
      const pm = room.state.pendingMove;
      const nextBot = room.state.players.find(
        (p) =>
          p.isBot &&
          p.id !== pm.playerId &&
          !pm.approvals.includes(p.id) &&
          !pm.rejections.includes(p.id)
      );
      if (!nextBot) return;

      this.botTimer = window.setTimeout(() => {
        if (this.simulatedOffline) return;
        const rooms = readMockRooms();
        const live = rooms[code];
        if (!live || !live.state.pendingMove || live.state.pendingMove.id !== pm.id) return;
        const looksRight = botEvaluatesClaim(pm.fromCardId, pm.cardId, pm.claimedMovie);
        const voted = applyVoteMove(live, nextBot.id, looksRight);
        if (voted.room) {
          rooms[code] = voted.room;
          writeMockRooms(rooms);
          this.emit(voted.room);
          this.scheduleBotStep(voted.room);
        }
      }, 950 + Math.floor(Math.random() * 650));
      return;
    }

    // 2. Otherwise if it's a bot's turn, pick a valid movie claim or draw+pass!
    const current = room.state.players.find((p) => p.id === room.state.currentTurnPlayerId);
    if (!current || !current.isBot) return;

    this.botTimer = window.setTimeout(() => {
      if (this.simulatedOffline) return;
      const rooms = readMockRooms();
      const live = rooms[code];
      if (!live || live.state.status !== 'playing' || live.state.pendingMove) return;
      if (live.state.currentTurnPlayerId !== current.id) return;

      const move = pickBotCard(live, current.id);
      if (move) {
        const res = applySubmitMove(live, current.id, move.cardId, move.movieTitle);
        if (res.room) {
          rooms[code] = res.room;
          writeMockRooms(rooms);
          this.emit(res.room);
          // Let other bots vote; human player still votes 👍 or 👎!
          this.scheduleBotStep(res.room);
        }
        return;
      }

      if (!live.state.hasDrawnThisTurn) {
        const drawn = applyDrawCard(live, current.id);
        if (drawn.room) {
          rooms[code] = drawn.room;
          writeMockRooms(rooms);
          this.emit(drawn.room);

          this.botTimer = window.setTimeout(() => {
            if (this.simulatedOffline) return;
            const latestRooms = readMockRooms();
            const r2 = latestRooms[code];
            if (!r2 || r2.state.currentTurnPlayerId !== current.id || r2.state.pendingMove) return;
            const afterMove = pickBotCard(r2, current.id);
            if (afterMove) {
              const s2 = applySubmitMove(r2, current.id, afterMove.cardId, afterMove.movieTitle);
              if (s2.room) {
                latestRooms[code] = s2.room;
                writeMockRooms(latestRooms);
                this.emit(s2.room);
                this.scheduleBotStep(s2.room);
                return;
              }
            }
            const passed = applyPassTurn(r2, current.id);
            if (passed.room) {
              latestRooms[code] = passed.room;
              writeMockRooms(latestRooms);
              this.emit(passed.room);
              this.scheduleBotStep(passed.room);
            }
          }, 850);
        }
      }
    }, 1100 + Math.floor(Math.random() * 550));
  }

  setSimulatedOffline(offline: boolean) {
    this.simulatedOffline = offline;
    if (offline) {
      this.callbacks?.onConnectionChange('offline');
    } else {
      this.callbacks?.onConnectionChange('reconnecting');
      window.setTimeout(() => {
        if (!this.activeSession) return;
        const rooms = readMockRooms();
        const room = rooms[this.activeSession.roomCode];
        this.callbacks?.onConnectionChange('connected');
        if (room) {
          this.emit(room);
          this.scheduleBotStep(room);
        }
      }, 900);
    }
  }

  createRoom(playerName: string, settings?: Partial<RoomSettings>, botCount = 2): {
    session: SessionRecord;
    snapshot: ClientRoomSnapshot;
  } {
    const rooms = readMockRooms();
    let code = generateRoomCode();
    while (rooms[code]) code = generateRoomCode();

    const host = createPlayer(playerName, 0, true, false);
    const token = generateToken();
    const players = [host];

    const clampedBots = Math.min(Math.max(botCount, 0), MAX_PLAYERS - 1);
    for (let i = 0; i < clampedBots; i++) {
      players.push(createPlayer(BOT_NAMES[i % BOT_NAMES.length], i + 1, false, true));
    }

    const now = new Date().toISOString();
    const internal: InternalRoomState = {
      drawPile: [],
      discardPile: [],
      hands: {},
      tokens: { [host.id]: token },
      drawnCardByPlayer: {},
      state: {
        roomCode: code,
        status: 'waiting',
        hostId: host.id,
        settings: { ...DEFAULT_SETTINGS, ...settings },
        players,
        topCardId: null,
        previousTopCardId: null,
        drawPileCount: 75,
        discardCount: 0,
        currentTurnPlayerId: null,
        turnStartedAt: null,
        hasDrawnThisTurn: false,
        drawnCardId: null,
        pendingMove: null,
        moveVersion: 1,
        winnerId: null,
        winningMovieTitle: null,
        winningMovieYear: null,
        lastCombo: null,
        logs: [
          createLog('system', host.id, host.name, `Room ${code} opened.`),
        ],
        chat: [],
        updatedAt: now,
      },
    };

    rooms[code] = internal;
    writeMockRooms(rooms);

    const session: SessionRecord = {
      roomCode: code,
      playerId: host.id,
      playerName: host.name,
      sessionToken: token,
      mode: 'mock',
    };

    return { session, snapshot: this.toSnapshot(internal, host.id) };
  }

  addBot(session: SessionRecord): ActionResult {
    const rooms = readMockRooms();
    const room = rooms[session.roomCode];
    if (!room) return { ok: false, error: 'Room not found.', code: 'ROOM_NOT_FOUND' };
    if (room.state.status !== 'waiting') return { ok: false, error: 'Match already started.', code: 'ALREADY_STARTED' };
    if (room.state.players.length >= MAX_PLAYERS) return { ok: false, error: 'Room is full (max 6 players).', code: 'ROOM_FULL' };
    if (room.tokens[session.playerId] !== session.sessionToken || room.state.hostId !== session.playerId) {
      return { ok: false, error: 'Only the host can add bots.', code: 'UNAUTHORIZED' };
    }

    const existingNames = new Set(room.state.players.map((p) => p.name));
    const botName =
      BOT_NAMES.find((n) => !existingNames.has(n)) ?? `Banisa Bot ${room.state.players.length}`;
    const usedSeats = new Set(room.state.players.map((p) => p.seatIndex));
    let seat = 0;
    while (usedSeats.has(seat)) seat++;
    const bot = createPlayer(botName, seat, false, true);

    room.state.players = [...room.state.players, bot].sort((a, b) => a.seatIndex - b.seatIndex);
    room.state.moveVersion += 1;
    rooms[session.roomCode] = room;
    writeMockRooms(rooms);
    this.emit(room);
    return { ok: true, snapshot: this.toSnapshot(room, session.playerId) };
  }

  removePlayer(session: SessionRecord, targetPlayerId: string): ActionResult {
    const rooms = readMockRooms();
    const room = rooms[session.roomCode];
    if (!room) return { ok: false, error: 'Room not found.', code: 'ROOM_NOT_FOUND' };
    if (room.state.status !== 'waiting') return { ok: false, error: 'Cannot remove players mid-game.', code: 'INVALID_MOVE' };
    if (room.tokens[session.playerId] !== session.sessionToken || room.state.hostId !== session.playerId) {
      return { ok: false, error: 'Only the host can manage seats.', code: 'UNAUTHORIZED' };
    }
    if (targetPlayerId === room.state.hostId) {
      return { ok: false, error: 'Host cannot remove themselves here.', code: 'INVALID_MOVE' };
    }
    room.state.players = room.state.players.filter((p) => p.id !== targetPlayerId);
    room.state.moveVersion += 1;
    rooms[session.roomCode] = room;
    writeMockRooms(rooms);
    this.emit(room);
    return { ok: true, snapshot: this.toSnapshot(room, session.playerId) };
  }

  joinRoom(roomCode: string): ActionResult {
    const code = roomCode.trim().toUpperCase();
    return {
      ok: false,
      error: `Practice room "${code}" is local-only. Switch to Online Rooms (Supabase) to join friends across devices!`,
      code: 'ROOM_NOT_FOUND',
    };
  }

  subscribe(session: SessionRecord, callbacks: RoomSubscriptionCallbacks): () => void {
    this.activeSession = session;
    this.callbacks = callbacks;
    callbacks.onConnectionChange(this.simulatedOffline ? 'offline' : 'connected');

    const rooms = readMockRooms();
    const room = rooms[session.roomCode];
    if (room && room.tokens[session.playerId] === session.sessionToken) {
      callbacks.onSnapshot(this.toSnapshot(room, session.playerId));
      this.scheduleBotStep(room);
    }

    return () => {
      if (this.botTimer) {
        window.clearTimeout(this.botTimer);
        this.botTimer = null;
      }
      this.callbacks = null;
      this.activeSession = null;
    };
  }

  getMyState(session: SessionRecord): ActionResult {
    const rooms = readMockRooms();
    const room = rooms[session.roomCode];
    if (!room) return { ok: false, error: 'Room not found.', code: 'ROOM_NOT_FOUND' };
    if (room.tokens[session.playerId] !== session.sessionToken) {
      return { ok: false, error: 'Invalid session token.', code: 'UNAUTHORIZED' };
    }
    return { ok: true, snapshot: this.toSnapshot(room, session.playerId) };
  }

  updateSettings(session: SessionRecord, patch: Partial<RoomSettings>): ActionResult {
    const rooms = readMockRooms();
    const room = rooms[session.roomCode];
    if (!room) return { ok: false, error: 'Room not found.', code: 'ROOM_NOT_FOUND' };
    if (room.tokens[session.playerId] !== session.sessionToken || room.state.hostId !== session.playerId) {
      return { ok: false, error: 'Only the host can change room settings.', code: 'UNAUTHORIZED' };
    }
    room.state.settings = { ...room.state.settings, ...patch };
    room.state.moveVersion += 1;
    rooms[session.roomCode] = room;
    writeMockRooms(rooms);
    this.emit(room);
    return { ok: true, snapshot: this.toSnapshot(room, session.playerId) };
  }

  startGame(session: SessionRecord): ActionResult {
    const rooms = readMockRooms();
    const room = rooms[session.roomCode];
    if (!room) return { ok: false, error: 'Room not found.', code: 'ROOM_NOT_FOUND' };
    if (room.tokens[session.playerId] !== session.sessionToken || room.state.hostId !== session.playerId) {
      return { ok: false, error: 'Only the host can start the show.', code: 'UNAUTHORIZED' };
    }
    if (room.state.players.length < MIN_PLAYERS) {
      return { ok: false, error: 'Need at least 2 players to start!', code: 'NEED_MORE_PLAYERS' };
    }
    const started = initializeMatch(room);
    rooms[session.roomCode] = started;
    writeMockRooms(rooms);
    this.emit(started);
    this.scheduleBotStep(started);
    return { ok: true, snapshot: this.toSnapshot(started, session.playerId) };
  }

  sendChat(session: SessionRecord, message: string): ActionResult {
    if (this.simulatedOffline) {
      return { ok: false, error: 'You are offline.', code: 'NETWORK_ERROR' };
    }
    const rooms = readMockRooms();
    const room = rooms[session.roomCode];
    if (!room) return { ok: false, error: 'Room not found.', code: 'ROOM_NOT_FOUND' };
    if (room.tokens[session.playerId] !== session.sessionToken) {
      return { ok: false, error: 'Unauthorized.', code: 'UNAUTHORIZED' };
    }
    const next = applyAddChat(room, session.playerId, message);
    rooms[session.roomCode] = next;
    writeMockRooms(rooms);
    this.emit(next);
    return { ok: true, snapshot: this.toSnapshot(next, session.playerId) };
  }

  submitMove(
    session: SessionRecord,
    cardId: string,
    claimedMovie: string,
    expectedVersion: number
  ): ActionResult {
    if (this.simulatedOffline) {
      return { ok: false, error: 'You are currently offline. Reconnecting...', code: 'NETWORK_ERROR' };
    }
    const rooms = readMockRooms();
    const room = rooms[session.roomCode];
    if (!room) return { ok: false, error: 'Room not found.', code: 'ROOM_NOT_FOUND' };
    if (room.tokens[session.playerId] !== session.sessionToken) {
      return { ok: false, error: 'Unauthorized move.', code: 'UNAUTHORIZED' };
    }
    if (room.state.moveVersion !== expectedVersion) {
      return {
        ok: false,
        error: 'Board updated — please check the latest top card.',
        code: 'STALE_STATE',
        snapshot: this.toSnapshot(room, session.playerId),
      };
    }
    const res = applySubmitMove(room, session.playerId, cardId, claimedMovie);
    if (!res.room) return { ok: false, error: res.error, code: res.code };
    rooms[session.roomCode] = res.room;
    writeMockRooms(rooms);
    this.emit(res.room);
    this.scheduleBotStep(res.room);
    return { ok: true, snapshot: this.toSnapshot(res.room, session.playerId) };
  }

  voteMove(session: SessionRecord, approve: boolean, expectedVersion: number): ActionResult {
    if (this.simulatedOffline) {
      return { ok: false, error: 'You are currently offline.', code: 'NETWORK_ERROR' };
    }
    const rooms = readMockRooms();
    const room = rooms[session.roomCode];
    if (!room) return { ok: false, error: 'Room not found.', code: 'ROOM_NOT_FOUND' };
    if (room.tokens[session.playerId] !== session.sessionToken) {
      return { ok: false, error: 'Unauthorized vote.', code: 'UNAUTHORIZED' };
    }
    if (room.state.moveVersion !== expectedVersion) {
      return {
        ok: false,
        error: 'Votes updated — syncing table.',
        code: 'STALE_STATE',
        snapshot: this.toSnapshot(room, session.playerId),
      };
    }
    const res = applyVoteMove(room, session.playerId, approve);
    if (!res.room) return { ok: false, error: res.error, code: res.code };
    rooms[session.roomCode] = res.room;
    writeMockRooms(rooms);
    this.emit(res.room);
    this.scheduleBotStep(res.room);
    return { ok: true, snapshot: this.toSnapshot(res.room, session.playerId) };
  }

  drawCard(session: SessionRecord, expectedVersion: number): ActionResult {
    if (this.simulatedOffline) {
      return { ok: false, error: 'You are currently offline.', code: 'NETWORK_ERROR' };
    }
    const rooms = readMockRooms();
    const room = rooms[session.roomCode];
    if (!room) return { ok: false, error: 'Room not found.', code: 'ROOM_NOT_FOUND' };
    if (room.tokens[session.playerId] !== session.sessionToken) {
      return { ok: false, error: 'Unauthorized action.', code: 'UNAUTHORIZED' };
    }
    if (room.state.moveVersion !== expectedVersion) {
      return {
        ok: false,
        error: 'Board updated — syncing latest state.',
        code: 'STALE_STATE',
        snapshot: this.toSnapshot(room, session.playerId),
      };
    }
    const res = applyDrawCard(room, session.playerId);
    if (!res.room) return { ok: false, error: res.error, code: res.code };
    rooms[session.roomCode] = res.room;
    writeMockRooms(rooms);
    this.emit(res.room);
    return { ok: true, snapshot: this.toSnapshot(res.room, session.playerId) };
  }

  passTurn(session: SessionRecord, expectedVersion: number): ActionResult {
    if (this.simulatedOffline) {
      return { ok: false, error: 'You are currently offline.', code: 'NETWORK_ERROR' };
    }
    const rooms = readMockRooms();
    const room = rooms[session.roomCode];
    if (!room) return { ok: false, error: 'Room not found.', code: 'ROOM_NOT_FOUND' };
    if (room.tokens[session.playerId] !== session.sessionToken) {
      return { ok: false, error: 'Unauthorized action.', code: 'UNAUTHORIZED' };
    }
    if (room.state.moveVersion !== expectedVersion) {
      return {
        ok: false,
        error: 'Board updated — syncing latest state.',
        code: 'STALE_STATE',
        snapshot: this.toSnapshot(room, session.playerId),
      };
    }
    const res = applyPassTurn(room, session.playerId);
    if (!res.room) return { ok: false, error: res.error, code: res.code };
    rooms[session.roomCode] = res.room;
    writeMockRooms(rooms);
    this.emit(res.room);
    this.scheduleBotStep(res.room);
    return { ok: true, snapshot: this.toSnapshot(res.room, session.playerId) };
  }

  callBanisa(session: SessionRecord): ActionResult {
    const rooms = readMockRooms();
    const room = rooms[session.roomCode];
    if (!room) return { ok: false, error: 'Room not found.', code: 'ROOM_NOT_FOUND' };
    if (room.tokens[session.playerId] !== session.sessionToken) {
      return { ok: false, error: 'Unauthorized action.', code: 'UNAUTHORIZED' };
    }
    const next = applyCallBanisa(room, session.playerId);
    rooms[session.roomCode] = next;
    writeMockRooms(rooms);
    const p = next.state.players.find((x) => x.id === session.playerId);
    if (p) this.callbacks?.onBanisaBurst?.(p.name);
    this.emit(next);
    return { ok: true, snapshot: this.toSnapshot(next, session.playerId) };
  }
}

interface RpcEnvelope {
  ok: boolean;
  error?: string;
  code?: ActionResult['code'];
  session?: {
    roomCode: string;
    playerId: string;
    playerName: string;
    sessionToken: string;
  };
  snapshot?: {
    state: Omit<PublicGameState, 'chat'> & { chat?: ChatMessage[] };
    myPlayerId: string;
    myHand: string[];
  };
}

function mapRpcResponse(data: unknown, error: { message: string } | null): ActionResult {
  if (error) {
    return { ok: false, error: error.message, code: 'NETWORK_ERROR' };
  }
  const env = data as RpcEnvelope | null;
  if (!env) {
    return { ok: false, error: 'Empty response from server.', code: 'UNKNOWN' };
  }
  if (!env.ok) {
    return {
      ok: false,
      error: env.error ?? 'Action rejected by server.',
      code: env.code ?? 'INVALID_MOVE',
      snapshot: env.snapshot
        ? {
            ...env.snapshot,
            state: { ...env.snapshot.state, chat: env.snapshot.state.chat ?? [] },
            mode: 'supabase',
          }
        : undefined,
    };
  }
  return {
    ok: true,
    snapshot: env.snapshot
      ? {
          ...env.snapshot,
          state: { ...env.snapshot.state, chat: env.snapshot.state.chat ?? [] },
          mode: 'supabase',
        }
      : undefined,
  };
}

class SupabaseRoomService {
  private channel: RealtimeChannel | null = null;
  private reconnectTimer: number | null = null;
  private retryAttempt = 0;

  async createRoom(playerName: string, settings?: Partial<RoomSettings>): Promise<{
    ok: boolean;
    error?: string;
    session?: SessionRecord;
    snapshot?: ClientRoomSnapshot;
  }> {
    const sb = getSupabaseClient();
    if (!sb) return { ok: false, error: 'Supabase is not configured.' };

    const { data, error } = await sb.rpc('tfi_create_room', {
      p_player_name: playerName.trim(),
      p_settings: { ...DEFAULT_SETTINGS, ...settings },
    });

    if (error) return { ok: false, error: error.message };
    const env = data as RpcEnvelope;
    if (!env?.ok || !env.session || !env.snapshot) {
      return { ok: false, error: env?.error ?? 'Could not create room.' };
    }
    return {
      ok: true,
      session: { ...env.session, mode: 'supabase' },
      snapshot: {
        ...env.snapshot,
        state: { ...env.snapshot.state, chat: env.snapshot.state.chat ?? [] },
        mode: 'supabase',
      },
    };
  }

  async joinRoom(roomCode: string, playerName: string): Promise<{
    ok: boolean;
    error?: string;
    code?: ActionResult['code'];
    session?: SessionRecord;
    snapshot?: ClientRoomSnapshot;
  }> {
    const sb = getSupabaseClient();
    if (!sb) return { ok: false, error: 'Supabase is not configured.' };

    const { data, error } = await sb.rpc('tfi_join_room', {
      p_room_code: roomCode.trim().toUpperCase(),
      p_player_name: playerName.trim(),
    });

    if (error) return { ok: false, error: error.message, code: 'NETWORK_ERROR' };
    const env = data as RpcEnvelope;
    if (!env?.ok || !env.session || !env.snapshot) {
      return { ok: false, error: env?.error ?? 'Could not join room.', code: env?.code };
    }
    return {
      ok: true,
      session: { ...env.session, mode: 'supabase' },
      snapshot: {
        ...env.snapshot,
        state: { ...env.snapshot.state, chat: env.snapshot.state.chat ?? [] },
        mode: 'supabase',
      },
    };
  }

  async getMyState(session: SessionRecord): Promise<ActionResult> {
    const sb = getSupabaseClient();
    if (!sb) return { ok: false, error: 'Supabase is not configured.', code: 'NETWORK_ERROR' };
    const { data, error } = await sb.rpc('tfi_get_state', {
      p_room_code: session.roomCode,
      p_session_token: session.sessionToken,
    });
    return mapRpcResponse(data, error);
  }

  async updateSettings(session: SessionRecord, patch: Partial<RoomSettings>): Promise<ActionResult> {
    const sb = getSupabaseClient();
    if (!sb) return { ok: false, error: 'Supabase is not configured.', code: 'NETWORK_ERROR' };
    const { data, error } = await sb.rpc('tfi_update_settings', {
      p_room_code: session.roomCode,
      p_session_token: session.sessionToken,
      p_settings_patch: patch,
    });
    return mapRpcResponse(data, error);
  }

  async startGame(session: SessionRecord): Promise<ActionResult> {
    const sb = getSupabaseClient();
    if (!sb) return { ok: false, error: 'Supabase is not configured.', code: 'NETWORK_ERROR' };
    const { data, error } = await sb.rpc('tfi_start_game', {
      p_room_code: session.roomCode,
      p_session_token: session.sessionToken,
    });
    return mapRpcResponse(data, error);
  }

  async sendChat(session: SessionRecord, message: string): Promise<ActionResult> {
    const sb = getSupabaseClient();
    if (!sb) return { ok: false, error: 'Supabase is not configured.', code: 'NETWORK_ERROR' };
    const { data, error } = await sb.rpc('tfi_send_chat', {
      p_room_code: session.roomCode,
      p_session_token: session.sessionToken,
      p_message: message.trim(),
    });
    return mapRpcResponse(data, error);
  }

  async submitMove(
    session: SessionRecord,
    cardId: string,
    claimedMovie: string,
    expectedVersion: number
  ): Promise<ActionResult> {
    const sb = getSupabaseClient();
    if (!sb) return { ok: false, error: 'Supabase is not configured.', code: 'NETWORK_ERROR' };
    const { data, error } = await sb.rpc('tfi_submit_move', {
      p_room_code: session.roomCode,
      p_session_token: session.sessionToken,
      p_card_id: cardId,
      p_movie_name: claimedMovie.trim(),
      p_expected_version: expectedVersion,
    });
    return mapRpcResponse(data, error);
  }

  async voteMove(
    session: SessionRecord,
    approve: boolean,
    expectedVersion: number
  ): Promise<ActionResult> {
    const sb = getSupabaseClient();
    if (!sb) return { ok: false, error: 'Supabase is not configured.', code: 'NETWORK_ERROR' };
    const { data, error } = await sb.rpc('tfi_vote_move', {
      p_room_code: session.roomCode,
      p_session_token: session.sessionToken,
      p_approve: approve,
      p_expected_version: expectedVersion,
    });
    return mapRpcResponse(data, error);
  }

  async drawCard(session: SessionRecord, expectedVersion: number): Promise<ActionResult> {
    const sb = getSupabaseClient();
    if (!sb) return { ok: false, error: 'Supabase is not configured.', code: 'NETWORK_ERROR' };
    const { data, error } = await sb.rpc('tfi_draw_card', {
      p_room_code: session.roomCode,
      p_session_token: session.sessionToken,
      p_expected_version: expectedVersion,
    });
    return mapRpcResponse(data, error);
  }

  async passTurn(session: SessionRecord, expectedVersion: number): Promise<ActionResult> {
    const sb = getSupabaseClient();
    if (!sb) return { ok: false, error: 'Supabase is not configured.', code: 'NETWORK_ERROR' };
    const { data, error } = await sb.rpc('tfi_pass_turn', {
      p_room_code: session.roomCode,
      p_session_token: session.sessionToken,
      p_expected_version: expectedVersion,
    });
    return mapRpcResponse(data, error);
  }

  async callBanisa(session: SessionRecord): Promise<ActionResult> {
    const sb = getSupabaseClient();
    if (!sb) return { ok: false, error: 'Supabase is not configured.', code: 'NETWORK_ERROR' };
    const { data, error } = await sb.rpc('tfi_call_banisa', {
      p_room_code: session.roomCode,
      p_session_token: session.sessionToken,
    });
    return mapRpcResponse(data, error);
  }

  async leaveRoom(session: SessionRecord): Promise<void> {
    const sb = getSupabaseClient();
    if (!sb) return;
    await sb.rpc('tfi_leave_room', {
      p_room_code: session.roomCode,
      p_session_token: session.sessionToken,
    });
  }

  async sendHeartbeat(session: SessionRecord, isOnline: boolean): Promise<void> {
    const sb = getSupabaseClient();
    if (!sb) return;
    await sb.rpc('tfi_heartbeat', {
      p_room_code: session.roomCode,
      p_session_token: session.sessionToken,
      p_is_online: isOnline,
    });
  }

  subscribe(session: SessionRecord, callbacks: RoomSubscriptionCallbacks): () => void {
    const sb = getSupabaseClient();
    if (!sb) {
      callbacks.onConnectionChange('offline');
      return () => {};
    }

    let unsubscribed = false;

    const fetchAndEmit = async () => {
      if (unsubscribed) return;
      const res = await this.getMyState(session);
      if (res.ok && res.snapshot) {
        callbacks.onSnapshot(res.snapshot);
      } else if (res.code === 'UNAUTHORIZED' || res.code === 'ROOM_NOT_FOUND') {
        callbacks.onError?.(res.error ?? 'Session expired.');
      }
    };

    const connect = () => {
      if (unsubscribed) return;
      if (this.channel) {
        sb.removeChannel(this.channel);
        this.channel = null;
      }

      const channel = sb.channel(`tfi-room:${session.roomCode}`, {
        config: {
          presence: { key: session.playerId },
          broadcast: { self: false },
        },
      });

      channel
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'rooms', filter: `code=eq.${session.roomCode}` },
          () => { fetchAndEmit(); }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'room_players', filter: `room_code=eq.${session.roomCode}` },
          () => { fetchAndEmit(); }
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'room_chat_messages', filter: `room_code=eq.${session.roomCode}` },
          () => { fetchAndEmit(); }
        )
        .on('presence', { event: 'sync' }, () => {
          fetchAndEmit();
        })
        .subscribe((status) => {
          if (unsubscribed) return;
          if (status === 'SUBSCRIBED') {
            this.retryAttempt = 0;
            callbacks.onConnectionChange('connected');
            channel.track({ playerId: session.playerId, onlineAt: new Date().toISOString() }).catch(() => {});
            this.sendHeartbeat(session, true).catch(() => {});
            fetchAndEmit();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            callbacks.onConnectionChange('reconnecting');
            const delay = Math.min(1000 * 2 ** this.retryAttempt, 10000);
            this.retryAttempt += 1;
            if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
            this.reconnectTimer = window.setTimeout(connect, delay);
          }
        });

      this.channel = channel;
    };

    connect();

    const heartbeatId = window.setInterval(() => {
      if (!unsubscribed && navigator.onLine) {
        this.sendHeartbeat(session, true).catch(() => {});
      }
    }, 20000);

    return () => {
      unsubscribed = true;
      window.clearInterval(heartbeatId);
      if (this.reconnectTimer) {
        window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      if (this.channel) {
        this.sendHeartbeat(session, false).catch(() => {});
        sb.removeChannel(this.channel);
        this.channel = null;
      }
    };
  }
}

export const mockRoomService = new LocalMockRoomService();
export const supabaseRoomService = new SupabaseRoomService();

export function getDefaultPlayMode(): PlayMode {
  return isSupabaseConfigured ? 'supabase' : 'mock';
}

export function buildShareLink(roomCode: string): string {
  if (typeof window === 'undefined') return `?room=${roomCode}`;
  const url = new URL(window.location.href);
  url.searchParams.set('room', roomCode.toUpperCase());
  return url.toString();
}
