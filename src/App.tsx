import { useCallback, useEffect, useRef, useState } from 'react';
import { GameTable } from './components/GameTable';
import { LobbyScreen } from './components/LobbyScreen';
import { ReconnectBanner } from './components/ReconnectBanner';
import { RulesModal } from './components/RulesModal';
import { WaitingRoom } from './components/WaitingRoom';
import { WinnerScreen } from './components/WinnerScreen';
import {
  getDefaultPlayMode,
  mockRoomService,
  supabaseRoomService,
} from './lib/roomService';
import { sound } from './lib/sound';
import {
  loadPlayerName,
  loadSession,
  savePlayerName,
  saveSession,
} from './lib/storage';
import type {
  ClientRoomSnapshot,
  ConnectionStatus,
  PlayMode,
  RoomSettings,
  SessionRecord,
} from './types/game';

interface ToastState {
  id: number;
  message: string;
  tone: 'error' | 'info' | 'success';
}

export default function App() {
  const [mode, setMode] = useState<PlayMode>(() => getDefaultPlayMode());
  const [savedName, setSavedName] = useState<string>(() => loadPlayerName());
  const [initialJoinCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const code = new URLSearchParams(window.location.search).get('room') ?? '';
    return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  });

  const [session, setSession] = useState<SessionRecord | null>(null);
  const [snapshot, setSnapshot] = useState<ClientRoomSnapshot | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connected');
  const [busy, setBusy] = useState(false);
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [rulesModal, setRulesModal] = useState<'rules' | 'deck' | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [banisaBurstName, setBanisaBurstName] = useState<string | null>(null);

  const prevTurnPlayerRef = useRef<string | null>(null);
  const prevMoveVersionRef = useRef<number>(0);
  const prevStatusRef = useRef<string | null>(null);
  const seenBanisaLogRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, tone: ToastState['tone'] = 'error') => {
    setToast({ id: Date.now(), message, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const triggerBanisaBurst = useCallback(
    (name: string) => {
      setBanisaBurstName(name);
      sound.banisa(soundEnabled);
      window.setTimeout(() => setBanisaBurstName(null), 1600);
    },
    [soundEnabled]
  );

  // Clean URL query param once captured into room state
  const syncUrlRoomParam = (roomCode: string | null) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (roomCode) {
      url.searchParams.set('room', roomCode);
    } else {
      url.searchParams.delete('room');
    }
    window.history.replaceState({}, '', url.toString());
  };

  // Restore saved session automatically on mount (supports browser refresh / reconnect!)
  useEffect(() => {
    const existing = loadSession();
    if (!existing) return;

    let cancelled = false;
    const restore = async () => {
      setMode(existing.mode);
      if (existing.mode === 'mock') {
        const res = mockRoomService.getMyState(existing);
        if (!cancelled && res.ok && res.snapshot) {
          setSession(existing);
          setSnapshot(res.snapshot);
          syncUrlRoomParam(existing.roomCode);
        } else if (!cancelled) {
          saveSession(null);
        }
      } else {
        setConnectionStatus('reconnecting');
        const res = await supabaseRoomService.getMyState(existing);
        if (!cancelled && res.ok && res.snapshot) {
          setSession(existing);
          setSnapshot(res.snapshot);
          setConnectionStatus('connected');
          syncUrlRoomParam(existing.roomCode);
        } else if (!cancelled) {
          if (res.code === 'UNAUTHORIZED' || res.code === 'ROOM_NOT_FOUND') {
            saveSession(null);
            setConnectionStatus('connected');
          } else {
            // Transient offline on reload — keep session ready to retry
            setSession(existing);
            setConnectionStatus('offline');
          }
        }
      }
    };

    restore();
    return () => {
      cancelled = true;
    };
  }, []);

  // Subscribe to active room updates (mock or Supabase Realtime)
  useEffect(() => {
    if (!session) return;

    const callbacks = {
      onSnapshot: (next: ClientRoomSnapshot) => {
        setSnapshot(next);
        // Play subtle contextual sounds on state changes
        const prevVer = prevMoveVersionRef.current;
        const prevTurn = prevTurnPlayerRef.current;
        const prevStatus = prevStatusRef.current;

        if (next.state.moveVersion !== prevVer) {
          if (next.state.status === 'finished' && prevStatus !== 'finished') {
            sound.win(soundEnabled);
          } else if (next.state.lastCombo && prevVer > 0 && next.state.status === 'playing') {
            sound.cardPlay(soundEnabled);
          }
          // Trigger BANISA marquee flash for any new banisa log entry across clients
          const latestBanisa = [...next.state.logs]
            .reverse()
            .find((l) => l.type === 'banisa' && !seenBanisaLogRef.current.has(l.id));
          if (latestBanisa) {
            seenBanisaLogRef.current.add(latestBanisa.id);
            if (prevVer > 0) {
              triggerBanisaBurst(latestBanisa.playerName);
            }
          }
          if (
            next.state.status === 'playing' &&
            next.state.currentTurnPlayerId === next.myPlayerId &&
            prevTurn !== next.myPlayerId &&
            prevVer > 0
          ) {
            sound.yourTurn(soundEnabled);
          }
        }
        prevMoveVersionRef.current = next.state.moveVersion;
        prevTurnPlayerRef.current = next.state.currentTurnPlayerId;
        prevStatusRef.current = next.state.status;
      },
      onConnectionChange: (status: ConnectionStatus) => {
        setConnectionStatus(status);
      },
      onBanisaBurst: (playerName: string) => {
        triggerBanisaBurst(playerName);
      },
      onError: (msg: string) => {
        showToast(msg, 'error');
        saveSession(null);
        setSession(null);
        setSnapshot(null);
        syncUrlRoomParam(null);
      },
    };

    if (session.mode === 'mock') {
      return mockRoomService.subscribe(session, callbacks);
    }
    return supabaseRoomService.subscribe(session, callbacks);
  }, [session, soundEnabled, triggerBanisaBurst, showToast]);

  // Listen to browser online / offline events for reconnect handling
  useEffect(() => {
    const handleOffline = () => {
      if (session) setConnectionStatus('offline');
    };
    const handleOnline = async () => {
      if (!session) return;
      setConnectionStatus('reconnecting');
      if (session.mode === 'mock') {
        const res = mockRoomService.getMyState(session);
        if (res.ok && res.snapshot) setSnapshot(res.snapshot);
        setConnectionStatus('connected');
      } else {
        const res = await supabaseRoomService.getMyState(session);
        if (res.ok && res.snapshot) {
          setSnapshot(res.snapshot);
          setConnectionStatus('connected');
          showToast('Back online! Table synced.', 'success');
        } else {
          setConnectionStatus('offline');
        }
      }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [session, showToast]);

  const handleRetryReconnect = async () => {
    if (!session) return;
    setConnectionStatus('reconnecting');
    if (session.mode === 'mock') {
      mockRoomService.setSimulatedOffline(false);
      showToast('Reconnected to the theatre!', 'success');
      return;
    }
    const res = await supabaseRoomService.getMyState(session);
    if (res.ok && res.snapshot) {
      setSnapshot(res.snapshot);
      setConnectionStatus('connected');
      showToast('Reconnected! Hand synced.', 'success');
    } else {
      setConnectionStatus('offline');
      showToast(res.error ?? 'Still unable to reach server.', 'error');
    }
  };

  const handleCreateRoom = async (name: string, botCount: number) => {
    setLobbyError(null);
    setSavedName(name);
    savePlayerName(name);
    setBusy(true);
    try {
      if (mode === 'mock') {
        const { session: nextSession, snapshot: nextSnap } = mockRoomService.createRoom(
          name,
          undefined,
          botCount
        );
        saveSession(nextSession);
        setSession(nextSession);
        setSnapshot(nextSnap);
        syncUrlRoomParam(nextSession.roomCode);
      } else {
        const res = await supabaseRoomService.createRoom(name);
        if (!res.ok || !res.session || !res.snapshot) {
          setLobbyError(res.error ?? 'Could not create online room.');
          return;
        }
        saveSession(res.session);
        setSession(res.session);
        setSnapshot(res.snapshot);
        syncUrlRoomParam(res.session.roomCode);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (name: string, roomCode: string) => {
    setLobbyError(null);
    setSavedName(name);
    savePlayerName(name);
    setBusy(true);
    try {
      if (mode === 'mock') {
        const res = mockRoomService.joinRoom(roomCode);
        if (!res.ok || !res.snapshot) {
          setLobbyError(res.error ?? 'Room not found.');
          return;
        }
        showToast('Joined practice room!', 'info');
      } else {
        const res = await supabaseRoomService.joinRoom(roomCode, name);
        if (!res.ok || !res.session || !res.snapshot) {
          setLobbyError(res.error ?? 'Could not join room.');
          return;
        }
        saveSession(res.session);
        setSession(res.session);
        setSnapshot(res.snapshot);
        syncUrlRoomParam(res.session.roomCode);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleStart = async () => {
    if (!session) return;
    setBusy(true);
    try {
      const res =
        session.mode === 'mock'
          ? mockRoomService.startGame(session)
          : await supabaseRoomService.startGame(session);
      if (!res.ok) {
        showToast(res.error ?? 'Could not start match.', 'error');
      } else if (res.snapshot) {
        setSnapshot(res.snapshot);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateSettings = async (patch: Partial<RoomSettings>) => {
    if (!session) return;
    const res =
      session.mode === 'mock'
        ? mockRoomService.updateSettings(session, patch)
        : await supabaseRoomService.updateSettings(session, patch);
    if (!res.ok) {
      showToast(res.error ?? 'Could not update settings.', 'error');
    } else if (res.snapshot) {
      setSnapshot(res.snapshot);
    }
  };

  const handleAddBot = () => {
    if (!session || session.mode !== 'mock') return;
    const res = mockRoomService.addBot(session);
    if (!res.ok) showToast(res.error ?? 'Could not add bot.', 'error');
    else if (res.snapshot) setSnapshot(res.snapshot);
  };

  const handleRemovePlayer = (playerId: string) => {
    if (!session || session.mode !== 'mock') return;
    const res = mockRoomService.removePlayer(session, playerId);
    if (!res.ok) showToast(res.error ?? 'Could not remove player.', 'error');
    else if (res.snapshot) setSnapshot(res.snapshot);
  };

  const handleSendChat = async (message: string) => {
    if (!session || !message.trim()) return;
    const res =
      session.mode === 'mock'
        ? mockRoomService.sendChat(session, message)
        : await supabaseRoomService.sendChat(session, message);
    if (!res.ok) {
      showToast(res.error ?? 'Could not send message.', 'error');
    } else if (res.snapshot) {
      setSnapshot(res.snapshot);
    }
  };

  const handleSubmitMove = async (cardId: string, claimedMovie: string): Promise<boolean> => {
    if (!session || !snapshot) return false;
    setBusy(true);
    try {
      const expected = snapshot.state.moveVersion;
      const res =
        session.mode === 'mock'
          ? mockRoomService.submitMove(session, cardId, claimedMovie, expected)
          : await supabaseRoomService.submitMove(session, cardId, claimedMovie, expected);

      if (!res.ok) {
        sound.invalid(soundEnabled);
        showToast(res.error ?? 'Could not submit movie claim.', 'error');
        if (res.snapshot) setSnapshot(res.snapshot);
        return false;
      }

      if (res.snapshot) {
        setSnapshot(res.snapshot);
        showToast(`Claimed "${claimedMovie}" — waiting for everyone's 👍!`, 'info');
      }
      return true;
    } finally {
      setBusy(false);
    }
  };

  const handleVoteMove = async (approve: boolean): Promise<boolean> => {
    if (!session || !snapshot) return false;
    setBusy(true);
    try {
      const expected = snapshot.state.moveVersion;
      const res =
        session.mode === 'mock'
          ? mockRoomService.voteMove(session, approve, expected)
          : await supabaseRoomService.voteMove(session, approve, expected);

      if (!res.ok) {
        sound.invalid(soundEnabled);
        showToast(res.error ?? 'Could not record vote.', 'error');
        if (res.snapshot) setSnapshot(res.snapshot);
        return false;
      }

      if (res.snapshot) {
        setSnapshot(res.snapshot);
        if (!approve) {
          sound.invalid(soundEnabled);
          showToast('Voted Wrong! Claimant drew +1 penalty card.', 'error');
        } else {
          sound.cardDraw(soundEnabled);
          showToast('Thumbs up sent!', 'success');
        }
      }
      return true;
    } finally {
      setBusy(false);
    }
  };

  const handleDrawCard = async () => {
    if (!session || !snapshot) return;
    setBusy(true);
    try {
      const expected = snapshot.state.moveVersion;
      const res =
        session.mode === 'mock'
          ? mockRoomService.drawCard(session, expected)
          : await supabaseRoomService.drawCard(session, expected);
      if (!res.ok) {
        sound.invalid(soundEnabled);
        showToast(res.error ?? 'Could not draw card.', 'error');
        if (res.snapshot) setSnapshot(res.snapshot);
        return;
      }
      sound.cardDraw(soundEnabled);
      if (res.snapshot) setSnapshot(res.snapshot);
    } finally {
      setBusy(false);
    }
  };

  const handlePassTurn = async () => {
    if (!session || !snapshot) return;
    setBusy(true);
    try {
      const expected = snapshot.state.moveVersion;
      const res =
        session.mode === 'mock'
          ? mockRoomService.passTurn(session, expected)
          : await supabaseRoomService.passTurn(session, expected);
      if (!res.ok) {
        showToast(res.error ?? 'Could not pass turn.', 'error');
        if (res.snapshot) setSnapshot(res.snapshot);
        return;
      }
      if (res.snapshot) setSnapshot(res.snapshot);
    } finally {
      setBusy(false);
    }
  };

  const handleCallBanisa = async () => {
    if (!session) return;
    const res =
      session.mode === 'mock'
        ? mockRoomService.callBanisa(session)
        : await supabaseRoomService.callBanisa(session);
    if (res.ok && res.snapshot) {
      setSnapshot(res.snapshot);
      if (session.mode === 'supabase') {
        const me = res.snapshot.state.players.find((p) => p.id === session.playerId);
        if (me) triggerBanisaBurst(me.name);
      }
    }
  };

  const handleLeave = async () => {
    if (session?.mode === 'supabase') {
      await supabaseRoomService.leaveRoom(session).catch(() => {});
    }
    saveSession(null);
    setSession(null);
    setSnapshot(null);
    setConnectionStatus('connected');
    setLobbyError(null);
    prevTurnPlayerRef.current = null;
    prevMoveVersionRef.current = 0;
    prevStatusRef.current = null;
    seenBanisaLogRef.current.clear();
    syncUrlRoomParam(null);
  };

  return (
    <div className="cinema-grain min-h-screen">
      {/* Global reconnect / offline banner */}
      {session && (
        <ReconnectBanner status={connectionStatus} onRetry={handleRetryReconnect} />
      )}

      {/* Toast notifications */}
      {toast && (
        <div
          key={toast.id}
          className="pointer-events-none fixed bottom-5 left-1/2 z-[70] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2"
          role="alert"
        >
          <div
            className={[
              'rounded-2xl border px-4 py-2.5 text-center text-xs font-extrabold shadow-2xl backdrop-blur-md',
              toast.tone === 'error'
                ? 'border-red-400/60 bg-red-950/92 text-red-100'
                : toast.tone === 'success'
                  ? 'border-amber-300/70 bg-[#2A190B]/92 text-amber-200'
                  : 'border-sky-400/50 bg-slate-900/92 text-sky-100',
            ].join(' ')}
          >
            {toast.message}
          </div>
        </div>
      )}

      {/* Screen Router */}
      {!snapshot || !session ? (
        <LobbyScreen
          initialName={savedName}
          initialJoinCode={initialJoinCode}
          mode={mode}
          busy={busy}
          error={lobbyError}
          onModeChange={(next) => {
            setMode(next);
            setLobbyError(null);
          }}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onOpenRules={(t) => setRulesModal(t)}
        />
      ) : snapshot.state.status === 'waiting' ? (
        <WaitingRoom
          state={snapshot.state}
          myPlayerId={snapshot.myPlayerId}
          mode={snapshot.mode}
          connectionStatus={connectionStatus}
          busy={busy}
          onStart={handleStart}
          onAddBot={handleAddBot}
          onRemovePlayer={handleRemovePlayer}
          onUpdateSettings={handleUpdateSettings}
          onLeave={handleLeave}
        />
      ) : snapshot.state.status === 'finished' ? (
        <WinnerScreen
          state={snapshot.state}
          myPlayerId={snapshot.myPlayerId}
          busy={busy}
          onRematch={handleStart}
          onLobby={handleLeave}
        />
      ) : (
        <GameTable
          state={snapshot.state}
          myPlayerId={snapshot.myPlayerId}
          myHand={snapshot.myHand}
          mode={snapshot.mode}
          connectionStatus={connectionStatus}
          soundEnabled={soundEnabled}
          busy={busy}
          banisaBurstName={banisaBurstName}
          onToggleSound={() => setSoundEnabled((s) => !s)}
          onSendChat={handleSendChat}
          onSubmitMove={handleSubmitMove}
          onVoteMove={handleVoteMove}
          onDrawCard={handleDrawCard}
          onPassTurn={handlePassTurn}
          onCallBanisa={handleCallBanisa}
          onSimulateDisconnect={
            snapshot.mode === 'mock'
              ? () => {
                  mockRoomService.setSimulatedOffline(true);
                  showToast('Simulated Wi-Fi drop! Tap Retry to reconnect.', 'info');
                }
              : undefined
          }
          onOpenRules={(t) => setRulesModal(t)}
          onLeave={handleLeave}
        />
      )}

      {/* Rules & 75-Card Deck Explorer */}
      {rulesModal && (
        <RulesModal initialTab={rulesModal} onClose={() => setRulesModal(null)} />
      )}
    </div>
  );
}
