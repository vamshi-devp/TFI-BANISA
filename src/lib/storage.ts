import type { SessionRecord } from '../types/game';

const SESSION_KEY = 'tfi_banisa_active_session_v1';
const PLAYER_NAME_KEY = 'tfi_banisa_player_name_v1';
const MOCK_ROOMS_KEY = 'tfi_banisa_mock_rooms_v1';

export function saveSession(session: SessionRecord | null) {
  try {
    if (!session) {
      localStorage.removeItem(SESSION_KEY);
      return;
    }
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function loadSession(): SessionRecord | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SessionRecord;
    if (!parsed?.roomCode || !parsed?.playerId || !parsed?.sessionToken) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function savePlayerName(name: string) {
  try {
    localStorage.setItem(PLAYER_NAME_KEY, name);
  } catch {
    // Ignore
  }
}

export function loadPlayerName(): string {
  try {
    return localStorage.getItem(PLAYER_NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function getMockRoomsKey() {
  return MOCK_ROOMS_KEY;
}
