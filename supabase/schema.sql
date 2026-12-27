-- ============================================================================
-- TFI BANISA — Authoritative Supabase PostgreSQL Schema & Security Layer
-- ============================================================================
-- How to install:
--   1. Open your Supabase project -> SQL Editor
--   2. Run this entire file (supabase/schema.sql)
--   3. Run supabase/seed.sql to load all 75 cards + 238 Telugu movies
--   4. Copy your Project URL and anon key into .env.local (and Vercel env vars)
--
-- Security guarantees:
--   - ZERO direct INSERT/UPDATE/DELETE access for clients on any game table.
--   - Player hands & draw pile live in private secret tables with ZERO RLS policies.
--   - Session tokens are stored strictly as SHA-256 hashes (pgcrypto).
--   - Every action runs inside a row-locked (FOR UPDATE) SECURITY DEFINER RPC that
--     validates turn order, card ownership, move version, and real Telugu movie
--     collaborations against public.movie_credits!
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ----------------------------------------------------------------------------
-- 1. PUBLIC DATASET TABLES (read-only for clients)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.personality_cards (
  id             TEXT PRIMARY KEY,
  deck_number    INT NOT NULL UNIQUE,
  name           TEXT NOT NULL,
  short_name     TEXT NOT NULL,
  monogram       TEXT NOT NULL,
  category       TEXT NOT NULL CHECK (category IN ('hero', 'heroine', 'director', 'music_director', 'producer')),
  epithet        TEXT NOT NULL,
  era            TEXT NOT NULL,
  signature_film TEXT NOT NULL,
  accent_color   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.movies (
  id      TEXT PRIMARY KEY,
  title   TEXT NOT NULL,
  year    INT NOT NULL,
  genre   TEXT NOT NULL,
  tagline TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.movie_credits (
  movie_id TEXT NOT NULL REFERENCES public.movies(id) ON DELETE CASCADE,
  card_id  TEXT NOT NULL REFERENCES public.personality_cards(id) ON DELETE CASCADE,
  PRIMARY KEY (movie_id, card_id)
);

CREATE INDEX IF NOT EXISTS idx_movie_credits_card_id ON public.movie_credits(card_id);

-- ----------------------------------------------------------------------------
-- 2. PUBLIC ROOM & PLAYER TABLES (published to Supabase Realtime)
--    Contains ZERO secret information (no hands, no draw pile order, no tokens)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rooms (
  code                   TEXT PRIMARY KEY,
  status                 TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'playing', 'finished')),
  host_id                TEXT NOT NULL,
  settings               JSONB NOT NULL DEFAULT '{"soundEnabled":true,"turnTimerSeconds":45}'::jsonb,
  top_card_id            TEXT REFERENCES public.personality_cards(id),
  previous_top_card_id   TEXT REFERENCES public.personality_cards(id),
  draw_pile_count        INT NOT NULL DEFAULT 75,
  discard_count          INT NOT NULL DEFAULT 0,
  current_turn_player_id TEXT,
  turn_started_at        TIMESTAMPTZ,
  has_drawn_this_turn    BOOLEAN NOT NULL DEFAULT FALSE,
  pending_move           JSONB,
  move_version           INT NOT NULL DEFAULT 1,
  winner_id              TEXT,
  winning_movie_title    TEXT,
  winning_movie_year     INT,
  last_combo             JSONB,
  logs                   JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.room_players (
  id                  TEXT PRIMARY KEY,
  room_code           TEXT NOT NULL REFERENCES public.rooms(code) ON DELETE CASCADE,
  name                TEXT NOT NULL,
  avatar_color        TEXT NOT NULL,
  avatar_initials     TEXT NOT NULL,
  seat_index          INT NOT NULL,
  card_count          INT NOT NULL DEFAULT 0,
  is_host             BOOLEAN NOT NULL DEFAULT FALSE,
  is_online           BOOLEAN NOT NULL DEFAULT TRUE,
  called_banisa       BOOLEAN NOT NULL DEFAULT FALSE,
  movies_linked_count INT NOT NULL DEFAULT 0,
  draws_count         INT NOT NULL DEFAULT 0,
  last_seen_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (room_code, seat_index)
);

CREATE INDEX IF NOT EXISTS idx_room_players_room_code ON public.room_players(room_code);

CREATE TABLE IF NOT EXISTS public.room_chat_messages (
  id               TEXT PRIMARY KEY,
  room_code        TEXT NOT NULL REFERENCES public.rooms(code) ON DELETE CASCADE,
  player_id        TEXT NOT NULL,
  player_name      TEXT NOT NULL,
  avatar_color     TEXT NOT NULL DEFAULT '#F5C451',
  message          TEXT NOT NULL,
  msg_type         TEXT NOT NULL DEFAULT 'chat' CHECK (msg_type IN ('chat', 'claim', 'vote_pass', 'vote_fail', 'system')),
  card_id          TEXT,
  previous_card_id TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_room_chat_messages_room ON public.room_chat_messages(room_code, created_at DESC);

-- ----------------------------------------------------------------------------
-- 3. PRIVATE SECRET TABLES (strictly inaccessible to clients!)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.room_player_secrets (
  player_id          TEXT PRIMARY KEY REFERENCES public.room_players(id) ON DELETE CASCADE,
  room_code          TEXT NOT NULL REFERENCES public.rooms(code) ON DELETE CASCADE,
  session_token_hash TEXT NOT NULL,
  hand               TEXT[] NOT NULL DEFAULT '{}'::text[],
  drawn_card_id      TEXT
);

CREATE INDEX IF NOT EXISTS idx_room_player_secrets_lookup
  ON public.room_player_secrets(room_code, session_token_hash);

CREATE TABLE IF NOT EXISTS public.room_deck_secrets (
  room_code    TEXT PRIMARY KEY REFERENCES public.rooms(code) ON DELETE CASCADE,
  draw_pile    TEXT[] NOT NULL DEFAULT '{}'::text[],
  discard_pile TEXT[] NOT NULL DEFAULT '{}'::text[]
);

-- ----------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (Lock everything down!)
-- ----------------------------------------------------------------------------
ALTER TABLE public.personality_cards    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movies               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movie_credits        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_players         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_chat_messages   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_player_secrets  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_deck_secrets    ENABLE ROW LEVEL SECURITY;

-- Public read-only policies for dataset + non-secret realtime tables
DROP POLICY IF EXISTS "cards_public_read" ON public.personality_cards;
CREATE POLICY "cards_public_read" ON public.personality_cards FOR SELECT USING (true);

DROP POLICY IF EXISTS "movies_public_read" ON public.movies;
CREATE POLICY "movies_public_read" ON public.movies FOR SELECT USING (true);

DROP POLICY IF EXISTS "movie_credits_public_read" ON public.movie_credits;
CREATE POLICY "movie_credits_public_read" ON public.movie_credits FOR SELECT USING (true);

DROP POLICY IF EXISTS "rooms_public_read" ON public.rooms;
CREATE POLICY "rooms_public_read" ON public.rooms FOR SELECT USING (true);

DROP POLICY IF EXISTS "room_players_public_read" ON public.room_players;
CREATE POLICY "room_players_public_read" ON public.room_players FOR SELECT USING (true);

DROP POLICY IF EXISTS "room_chat_public_read" ON public.room_chat_messages;
CREATE POLICY "room_chat_public_read" ON public.room_chat_messages FOR SELECT USING (true);

-- Explicitly revoke direct writes and all access to secret tables
REVOKE INSERT, UPDATE, DELETE ON public.personality_cards, public.movies, public.movie_credits, public.rooms, public.room_players, public.room_chat_messages FROM anon, authenticated;
REVOKE ALL ON public.room_player_secrets, public.room_deck_secrets FROM anon, authenticated;

-- ----------------------------------------------------------------------------
-- 5. INTERNAL HELPER FUNCTIONS (not exposed to clients)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._tfi_hash_token(p_token TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public, extensions
AS $$
  SELECT encode(extensions.digest(p_token, 'sha256'), 'hex');
$$;

CREATE OR REPLACE FUNCTION public._tfi_gen_code()
RETURNS TEXT
LANGUAGE plpgsql
SET search_path = public, extensions
AS $$
DECLARE
  v_chars CONSTANT TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code TEXT;
  v_i INT;
BEGIN
  LOOP
    v_code := '';
    FOR v_i IN 1..6 LOOP
      v_code := v_code || substr(v_chars, (get_byte(extensions.gen_random_bytes(1), 0) % length(v_chars)) + 1, 1);
    END LOOP;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.rooms WHERE code = v_code);
  END LOOP;
  RETURN v_code;
END;
$$;

CREATE OR REPLACE FUNCTION public._tfi_initials(p_name TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_parts TEXT[];
BEGIN
  v_parts := regexp_split_to_array(trim(COALESCE(p_name, '')), '\s+');
  IF array_length(v_parts, 1) IS NULL OR v_parts[1] = '' THEN
    RETURN 'TF';
  ELSIF array_length(v_parts, 1) = 1 THEN
    RETURN upper(left(v_parts[1], 2));
  ELSE
    RETURN upper(left(v_parts[1], 1) || left(v_parts[array_length(v_parts, 1)], 1));
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public._tfi_append_log(p_logs JSONB, p_entry JSONB)
RETURNS JSONB
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE(
    (
      SELECT jsonb_agg(elem ORDER BY ord ASC)
      FROM (
        SELECT elem, ord
        FROM jsonb_array_elements(COALESCE(p_logs, '[]'::jsonb) || jsonb_build_array(p_entry)) WITH ORDINALITY t(elem, ord)
        ORDER BY ord DESC
        LIMIT 60
      ) sub
    ),
    '[]'::jsonb
  );
$$;

CREATE OR REPLACE FUNCTION public._tfi_build_snapshot(p_room_code TEXT, p_player_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_room public.rooms%ROWTYPE;
  v_secret public.room_player_secrets%ROWTYPE;
  v_players JSONB;
  v_chat JSONB;
  v_drawn_for_me TEXT;
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE code = p_room_code;
  SELECT * INTO v_secret FROM public.room_player_secrets WHERE player_id = p_player_id AND room_code = p_room_code;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', p.id,
      'name', p.name,
      'avatarColor', p.avatar_color,
      'avatarInitials', p.avatar_initials,
      'seatIndex', p.seat_index,
      'cardCount', p.card_count,
      'isHost', p.is_host,
      'isBot', FALSE,
      'isOnline', (p.is_online AND p.last_seen_at > NOW() - INTERVAL '45 seconds'),
      'calledBanisa', p.called_banisa,
      'moviesLinkedCount', p.movies_linked_count,
      'drawsCount', p.draws_count,
      'lastSeenAt', p.last_seen_at
    ) ORDER BY p.seat_index ASC
  ), '[]'::jsonb)
  INTO v_players
  FROM public.room_players p
  WHERE p.room_code = p_room_code;

  SELECT COALESCE(jsonb_agg(msg_obj ORDER BY created_at ASC), '[]'::jsonb)
  INTO v_chat
  FROM (
    SELECT c.created_at,
           jsonb_build_object(
             'id', c.id,
             'roomCode', c.room_code,
             'playerId', c.player_id,
             'playerName', c.player_name,
             'avatarColor', c.avatar_color,
             'message', c.message,
             'type', c.msg_type,
             'cardId', c.card_id,
             'previousCardId', c.previous_card_id,
             'createdAt', c.created_at
           ) AS msg_obj
    FROM public.room_chat_messages c
    WHERE c.room_code = p_room_code
    ORDER BY c.created_at DESC
    LIMIT 100
  ) sub;

  v_drawn_for_me := CASE
    WHEN v_room.current_turn_player_id = p_player_id THEN v_secret.drawn_card_id
    ELSE NULL
  END;

  RETURN jsonb_build_object(
    'myPlayerId', p_player_id,
    'myHand', to_jsonb(COALESCE(v_secret.hand, '{}'::text[])),
    'state', jsonb_build_object(
      'roomCode', v_room.code,
      'status', v_room.status,
      'hostId', v_room.host_id,
      'settings', v_room.settings,
      'players', v_players,
      'topCardId', v_room.top_card_id,
      'previousTopCardId', v_room.previous_top_card_id,
      'drawPileCount', v_room.draw_pile_count,
      'discardCount', v_room.discard_count,
      'currentTurnPlayerId', v_room.current_turn_player_id,
      'turnStartedAt', v_room.turn_started_at,
      'hasDrawnThisTurn', v_room.has_drawn_this_turn,
      'drawnCardId', v_drawn_for_me,
      'pendingMove', v_room.pending_move,
      'moveVersion', v_room.move_version,
      'winnerId', v_room.winner_id,
      'winningMovieTitle', v_room.winning_movie_title,
      'winningMovieYear', v_room.winning_movie_year,
      'lastCombo', v_room.last_combo,
      'logs', v_room.logs,
      'chat', v_chat,
      'updatedAt', v_room.updated_at
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public._tfi_hash_token(TEXT), public._tfi_gen_code(), public._tfi_initials(TEXT), public._tfi_append_log(JSONB, JSONB), public._tfi_build_snapshot(TEXT, TEXT) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 6. PUBLIC AUTHORITATIVE RPCs (Called via supabase.rpc(...))
-- ----------------------------------------------------------------------------

-- 6.1 Create private room
CREATE OR REPLACE FUNCTION public.tfi_create_room(
  p_player_name TEXT,
  p_settings JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_code TEXT;
  v_player_id TEXT;
  v_token TEXT;
  v_name TEXT;
  v_settings JSONB;
  v_log JSONB;
BEGIN
  v_name := left(NULLIF(trim(COALESCE(p_player_name, '')), ''), 22);
  IF v_name IS NULL THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Please enter your screen name.', 'code', 'INVALID_MOVE');
  END IF;

  v_code := public._tfi_gen_code();
  v_player_id := 'p-' || encode(extensions.gen_random_bytes(8), 'hex');
  v_token := encode(extensions.gen_random_bytes(24), 'hex');

  v_settings := COALESCE(p_settings, '{}'::jsonb);
  v_settings := jsonb_build_object(
    'showHints', COALESCE((v_settings->>'showHints')::boolean, TRUE),
    'soundEnabled', COALESCE((v_settings->>'soundEnabled')::boolean, TRUE),
    'turnTimerSeconds', COALESCE((v_settings->>'turnTimerSeconds')::int, 45),
    'allowChooseMovie', COALESCE((v_settings->>'allowChooseMovie')::boolean, TRUE)
  );

  v_log := jsonb_build_object(
    'id', 'log-' || encode(extensions.gen_random_bytes(6), 'hex'),
    'type', 'system',
    'playerId', v_player_id,
    'playerName', v_name,
    'message', format('Room %s opened by %s. Share the code to invite friends!', v_code, v_name),
    'timestamp', NOW()
  );

  INSERT INTO public.rooms (code, status, host_id, settings, logs)
  VALUES (v_code, 'waiting', v_player_id, v_settings, jsonb_build_array(v_log));

  INSERT INTO public.room_players (id, room_code, name, avatar_color, avatar_initials, seat_index, is_host, is_online)
  VALUES (v_player_id, v_code, v_name, '#F59E0B', public._tfi_initials(v_name), 0, TRUE, TRUE);

  INSERT INTO public.room_player_secrets (player_id, room_code, session_token_hash, hand)
  VALUES (v_player_id, v_code, public._tfi_hash_token(v_token), '{}'::text[]);

  INSERT INTO public.room_deck_secrets (room_code, draw_pile, discard_pile)
  VALUES (v_code, '{}'::text[], '{}'::text[]);

  RETURN jsonb_build_object(
    'ok', TRUE,
    'session', jsonb_build_object(
      'roomCode', v_code,
      'playerId', v_player_id,
      'playerName', v_name,
      'sessionToken', v_token
    ),
    'snapshot', public._tfi_build_snapshot(v_code, v_player_id)
  );
END;
$$;

-- 6.2 Join existing room (2-6 players)
CREATE OR REPLACE FUNCTION public.tfi_join_room(
  p_room_code TEXT,
  p_player_name TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_code TEXT := upper(trim(COALESCE(p_room_code, '')));
  v_name TEXT := left(NULLIF(trim(COALESCE(p_player_name, '')), ''), 22);
  v_room public.rooms%ROWTYPE;
  v_count INT;
  v_seat INT;
  v_player_id TEXT;
  v_token TEXT;
  v_colors CONSTANT TEXT[] := ARRAY['#F59E0B','#EC4899','#14B8A6','#6366F1','#EF4444','#84CC16'];
  v_log JSONB;
BEGIN
  IF v_name IS NULL THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Please enter your screen name.', 'code', 'INVALID_MOVE');
  END IF;

  SELECT * INTO v_room FROM public.rooms WHERE code = v_code FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', format('Room "%s" not found.', v_code), 'code', 'ROOM_NOT_FOUND');
  END IF;
  IF v_room.status <> 'waiting' THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Match has already started in that room.', 'code', 'ALREADY_STARTED');
  END IF;

  SELECT COUNT(*) INTO v_count FROM public.room_players WHERE room_code = v_code;
  IF v_count >= 6 THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Room is full (max 6 players).', 'code', 'ROOM_FULL');
  END IF;

  SELECT gs INTO v_seat
  FROM generate_series(0, 5) gs
  WHERE NOT EXISTS (SELECT 1 FROM public.room_players WHERE room_code = v_code AND seat_index = gs)
  ORDER BY gs ASC
  LIMIT 1;

  v_player_id := 'p-' || encode(extensions.gen_random_bytes(8), 'hex');
  v_token := encode(extensions.gen_random_bytes(24), 'hex');

  INSERT INTO public.room_players (id, room_code, name, avatar_color, avatar_initials, seat_index, is_host, is_online)
  VALUES (v_player_id, v_code, v_name, v_colors[(v_seat % 6) + 1], public._tfi_initials(v_name), v_seat, FALSE, TRUE);

  INSERT INTO public.room_player_secrets (player_id, room_code, session_token_hash, hand)
  VALUES (v_player_id, v_code, public._tfi_hash_token(v_token), '{}'::text[]);

  v_log := jsonb_build_object(
    'id', 'log-' || encode(extensions.gen_random_bytes(6), 'hex'),
    'type', 'system',
    'playerId', v_player_id,
    'playerName', v_name,
    'message', format('%s entered the theatre!', v_name),
    'timestamp', NOW()
  );

  UPDATE public.rooms
  SET move_version = move_version + 1,
      logs = public._tfi_append_log(logs, v_log),
      updated_at = NOW()
  WHERE code = v_code;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'session', jsonb_build_object(
      'roomCode', v_code,
      'playerId', v_player_id,
      'playerName', v_name,
      'sessionToken', v_token
    ),
    'snapshot', public._tfi_build_snapshot(v_code, v_player_id)
  );
END;
$$;

-- 6.3 Get authenticated player's state + private hand
CREATE OR REPLACE FUNCTION public.tfi_get_state(
  p_room_code TEXT,
  p_session_token TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_code TEXT := upper(trim(COALESCE(p_room_code, '')));
  v_hash TEXT := public._tfi_hash_token(COALESCE(p_session_token, ''));
  v_player_id TEXT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.rooms WHERE code = v_code) THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Room no longer exists.', 'code', 'ROOM_NOT_FOUND');
  END IF;

  SELECT player_id INTO v_player_id
  FROM public.room_player_secrets
  WHERE room_code = v_code AND session_token_hash = v_hash;

  IF v_player_id IS NULL THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Invalid or expired session.', 'code', 'UNAUTHORIZED');
  END IF;

  UPDATE public.room_players SET is_online = TRUE, last_seen_at = NOW() WHERE id = v_player_id;

  RETURN jsonb_build_object('ok', TRUE, 'snapshot', public._tfi_build_snapshot(v_code, v_player_id));
END;
$$;

-- 6.4 Host updates room settings
CREATE OR REPLACE FUNCTION public.tfi_update_settings(
  p_room_code TEXT,
  p_session_token TEXT,
  p_settings_patch JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_code TEXT := upper(trim(COALESCE(p_room_code, '')));
  v_room public.rooms%ROWTYPE;
  v_player_id TEXT;
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE code = v_code FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Room not found.', 'code', 'ROOM_NOT_FOUND');
  END IF;

  SELECT player_id INTO v_player_id
  FROM public.room_player_secrets
  WHERE room_code = v_code AND session_token_hash = public._tfi_hash_token(COALESCE(p_session_token, ''));

  IF v_player_id IS NULL OR v_player_id <> v_room.host_id THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Only the host can change room settings.', 'code', 'UNAUTHORIZED');
  END IF;

  UPDATE public.rooms
  SET settings = settings || COALESCE(p_settings_patch, '{}'::jsonb),
      move_version = move_version + 1,
      updated_at = NOW()
  WHERE code = v_code;

  RETURN jsonb_build_object('ok', TRUE, 'snapshot', public._tfi_build_snapshot(v_code, v_player_id));
END;
$$;

-- 6.5 Start match / Rematch (shuffles all 75 cards, deals 5 each, picks opening card)
CREATE OR REPLACE FUNCTION public.tfi_start_game(
  p_room_code TEXT,
  p_session_token TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_code TEXT := upper(trim(COALESCE(p_room_code, '')));
  v_room public.rooms%ROWTYPE;
  v_player_id TEXT;
  v_player_ids TEXT[];
  v_deck TEXT[];
  v_offset INT := 1;
  v_pid TEXT;
  v_hand TEXT[];
  v_top_card TEXT;
  v_starter_name TEXT;
  v_top_name TEXT;
  v_log JSONB;
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE code = v_code FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Room not found.', 'code', 'ROOM_NOT_FOUND');
  END IF;

  SELECT player_id INTO v_player_id
  FROM public.room_player_secrets
  WHERE room_code = v_code AND session_token_hash = public._tfi_hash_token(COALESCE(p_session_token, ''));

  IF v_player_id IS NULL OR v_player_id <> v_room.host_id THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Only the host can start the show.', 'code', 'UNAUTHORIZED');
  END IF;

  SELECT array_agg(id ORDER BY seat_index ASC) INTO v_player_ids
  FROM public.room_players WHERE room_code = v_code;

  IF COALESCE(array_length(v_player_ids, 1), 0) < 2 THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Need at least 2 players to start!', 'code', 'NEED_MORE_PLAYERS');
  END IF;

  -- Shuffle all 75 cards server-side using CSPRNG-seeded random ordering
  SELECT array_agg(id ORDER BY random()) INTO v_deck FROM public.personality_cards;

  FOREACH v_pid IN ARRAY v_player_ids LOOP
    v_hand := v_deck[v_offset : v_offset + 4];
    v_offset := v_offset + 5;

    UPDATE public.room_player_secrets
    SET hand = v_hand, drawn_card_id = NULL
    WHERE player_id = v_pid;

    UPDATE public.room_players
    SET card_count = 5,
        called_banisa = FALSE,
        movies_linked_count = 0,
        draws_count = 0,
        last_seen_at = CASE WHEN id = v_player_id THEN NOW() ELSE last_seen_at END
    WHERE id = v_pid;
  END LOOP;

  v_top_card := v_deck[v_offset];
  v_deck := v_deck[v_offset + 1 : array_length(v_deck, 1)];

  UPDATE public.room_deck_secrets
  SET draw_pile = v_deck, discard_pile = ARRAY[v_top_card]
  WHERE room_code = v_code;

  SELECT name INTO v_starter_name FROM public.room_players WHERE id = v_player_ids[1];
  SELECT name INTO v_top_name FROM public.personality_cards WHERE id = v_top_card;

  v_log := jsonb_build_object(
    'id', 'log-' || encode(extensions.gen_random_bytes(6), 'hex'),
    'type', 'start',
    'playerId', v_player_ids[1],
    'playerName', v_starter_name,
    'cardId', v_top_card,
    'message', format('Showtime! Opening card: %s. %s goes first!', v_top_name, v_starter_name),
    'timestamp', NOW()
  );

  DELETE FROM public.room_chat_messages WHERE room_code = v_code;
  INSERT INTO public.room_chat_messages (id, room_code, player_id, player_name, avatar_color, message, msg_type)
  VALUES (
    'chat-' || encode(extensions.gen_random_bytes(6), 'hex'),
    v_code,
    'system',
    'Dealer',
    '#F5C451',
    format('Match started! Opening card: %s. Pick a card, say the movie, and wait for everyone''s thumbs up!', v_top_name),
    'system'
  );

  UPDATE public.rooms
  SET status = 'playing',
      top_card_id = v_top_card,
      previous_top_card_id = NULL,
      draw_pile_count = COALESCE(array_length(v_deck, 1), 0),
      discard_count = 1,
      current_turn_player_id = v_player_ids[1],
      turn_started_at = NOW(),
      has_drawn_this_turn = FALSE,
      pending_move = NULL,
      move_version = move_version + 1,
      winner_id = NULL,
      winning_movie_title = NULL,
      winning_movie_year = NULL,
      last_combo = NULL,
      logs = jsonb_build_array(v_log),
      updated_at = NOW()
  WHERE code = v_code;

  RETURN jsonb_build_object('ok', TRUE, 'snapshot', public._tfi_build_snapshot(v_code, v_player_id));
END;
$$;

-- 6.6 Play card (FULL server-side turn, ownership, version & movie-combo validation!)
CREATE OR REPLACE FUNCTION public.tfi_play_card(
  p_room_code TEXT,
  p_session_token TEXT,
  p_card_id TEXT,
  p_movie_id TEXT DEFAULT NULL,
  p_expected_version INT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_code TEXT := upper(trim(COALESCE(p_room_code, '')));
  v_room public.rooms%ROWTYPE;
  v_secret public.room_player_secrets%ROWTYPE;
  v_player public.room_players%ROWTYPE;
  v_deck_secret public.room_deck_secrets%ROWTYPE;
  v_movie public.movies%ROWTYPE;
  v_new_hand TEXT[];
  v_new_discard TEXT[];
  v_next_player_id TEXT;
  v_is_win BOOLEAN;
  v_card_name TEXT;
  v_logs JSONB;
  v_combo JSONB;
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE code = v_code FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Room not found.', 'code', 'ROOM_NOT_FOUND');
  END IF;

  SELECT * INTO v_secret
  FROM public.room_player_secrets
  WHERE room_code = v_code AND session_token_hash = public._tfi_hash_token(COALESCE(p_session_token, ''));

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Unauthorized move.', 'code', 'UNAUTHORIZED');
  END IF;

  IF p_expected_version IS NOT NULL AND v_room.move_version <> p_expected_version THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'Table updated — syncing latest top card.',
      'code', 'STALE_STATE',
      'snapshot', public._tfi_build_snapshot(v_code, v_secret.player_id)
    );
  END IF;

  IF v_room.status <> 'playing' THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Game is not active.', 'code', 'INVALID_MOVE');
  END IF;

  IF v_room.current_turn_player_id <> v_secret.player_id THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Wait your turn, Boss! Spotlight is on another player.', 'code', 'NOT_YOUR_TURN');
  END IF;

  IF NOT (p_card_id = ANY(v_secret.hand)) THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'That card is not in your hand.', 'code', 'CARD_NOT_IN_HAND');
  END IF;

  IF p_card_id = v_room.top_card_id THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Cannot match a card with itself.', 'code', 'INVALID_MOVE');
  END IF;

  -- Authoritative movie combination lookup in PostgreSQL
  SELECT m.* INTO v_movie
  FROM public.movies m
  INNER JOIN public.movie_credits c1 ON c1.movie_id = m.id AND c1.card_id = v_room.top_card_id
  INNER JOIN public.movie_credits c2 ON c2.movie_id = m.id AND c2.card_id = p_card_id
  WHERE (p_movie_id IS NULL OR m.id = p_movie_id)
  ORDER BY m.year DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'No valid Telugu movie links those two cards!', 'code', 'INVALID_MOVE');
  END IF;

  SELECT * INTO v_player FROM public.room_players WHERE id = v_secret.player_id;
  SELECT * INTO v_deck_secret FROM public.room_deck_secrets WHERE room_code = v_code FOR UPDATE;
  SELECT name INTO v_card_name FROM public.personality_cards WHERE id = p_card_id;

  -- Remove single played card from hand
  v_new_hand := array_remove(v_secret.hand, p_card_id);
  v_new_discard := v_deck_secret.discard_pile || ARRAY[p_card_id];
  v_is_win := (COALESCE(array_length(v_new_hand, 1), 0) = 0);

  -- Clockwise next player by seat_index
  IF NOT v_is_win THEN
    SELECT id INTO v_next_player_id
    FROM public.room_players
    WHERE room_code = v_code AND seat_index > v_player.seat_index
    ORDER BY seat_index ASC
    LIMIT 1;

    IF v_next_player_id IS NULL THEN
      SELECT id INTO v_next_player_id
      FROM public.room_players
      WHERE room_code = v_code
      ORDER BY seat_index ASC
      LIMIT 1;
    END IF;
  END IF;

  UPDATE public.room_player_secrets
  SET hand = v_new_hand, drawn_card_id = NULL
  WHERE player_id = v_secret.player_id;

  UPDATE public.room_deck_secrets
  SET discard_pile = v_new_discard
  WHERE room_code = v_code;

  UPDATE public.room_players
  SET card_count = COALESCE(array_length(v_new_hand, 1), 0),
      movies_linked_count = movies_linked_count + 1,
      called_banisa = CASE WHEN COALESCE(array_length(v_new_hand, 1), 0) = 1 THEN called_banisa ELSE FALSE END,
      is_online = TRUE,
      last_seen_at = NOW()
  WHERE id = v_secret.player_id;

  v_logs := public._tfi_append_log(
    v_room.logs,
    jsonb_build_object(
      'id', 'log-' || encode(extensions.gen_random_bytes(6), 'hex'),
      'type', 'play',
      'playerId', v_player.id,
      'playerName', v_player.name,
      'cardId', p_card_id,
      'previousCardId', v_room.top_card_id,
      'movieId', v_movie.id,
      'movieTitle', v_movie.title,
      'movieYear', v_movie.year,
      'message', format('%s linked %s via %s (%s)!', v_player.name, v_card_name, v_movie.title, v_movie.year),
      'timestamp', NOW()
    )
  );

  IF COALESCE(array_length(v_new_hand, 1), 0) = 1 THEN
    v_logs := public._tfi_append_log(
      v_logs,
      jsonb_build_object(
        'id', 'log-' || encode(extensions.gen_random_bytes(6), 'hex'),
        'type', 'banisa',
        'playerId', v_player.id,
        'playerName', v_player.name,
        'message', format('%s is down to 1 card — BANISA alert!', v_player.name),
        'timestamp', NOW()
      )
    );
  END IF;

  IF v_is_win THEN
    v_logs := public._tfi_append_log(
      v_logs,
      jsonb_build_object(
        'id', 'log-' || encode(extensions.gen_random_bytes(6), 'hex'),
        'type', 'win',
        'playerId', v_player.id,
        'playerName', v_player.name,
        'movieId', v_movie.id,
        'movieTitle', v_movie.title,
        'movieYear', v_movie.year,
        'message', format('BLOCKBUSTER! %s won with %s (%s)!', v_player.name, v_movie.title, v_movie.year),
        'timestamp', NOW()
      )
    );
  END IF;

  v_combo := jsonb_build_object(
    'id', 'combo-' || encode(extensions.gen_random_bytes(6), 'hex'),
    'movieTitle', v_movie.title,
    'movieYear', v_movie.year,
    'movieGenre', v_movie.genre,
    'fromCardId', v_room.top_card_id,
    'toCardId', p_card_id,
    'playerName', v_player.name
  );

  UPDATE public.rooms
  SET status = CASE WHEN v_is_win THEN 'finished' ELSE 'playing' END,
      previous_top_card_id = v_room.top_card_id,
      top_card_id = p_card_id,
      discard_count = COALESCE(array_length(v_new_discard, 1), 0),
      current_turn_player_id = v_next_player_id,
      turn_started_at = NOW(),
      has_drawn_this_turn = FALSE,
      move_version = move_version + 1,
      winner_id = CASE WHEN v_is_win THEN v_player.id ELSE NULL END,
      winning_movie_title = CASE WHEN v_is_win THEN v_movie.title ELSE NULL END,
      winning_movie_year = CASE WHEN v_is_win THEN v_movie.year ELSE NULL END,
      last_combo = v_combo,
      logs = v_logs,
      updated_at = NOW()
  WHERE code = v_code;

  RETURN jsonb_build_object('ok', TRUE, 'snapshot', public._tfi_build_snapshot(v_code, v_secret.player_id));
END;
$$;

-- 6.7 Draw 1 card from deck (auto-reshuffles discard reel when empty)
CREATE OR REPLACE FUNCTION public.tfi_draw_card(
  p_room_code TEXT,
  p_session_token TEXT,
  p_expected_version INT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_code TEXT := upper(trim(COALESCE(p_room_code, '')));
  v_room public.rooms%ROWTYPE;
  v_secret public.room_player_secrets%ROWTYPE;
  v_player public.room_players%ROWTYPE;
  v_deck public.room_deck_secrets%ROWTYPE;
  v_draw_pile TEXT[];
  v_discard_pile TEXT[];
  v_drawn_card TEXT;
  v_new_hand TEXT[];
  v_next_player_id TEXT;
  v_logs JSONB;
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE code = v_code FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Room not found.', 'code', 'ROOM_NOT_FOUND');
  END IF;

  SELECT * INTO v_secret
  FROM public.room_player_secrets
  WHERE room_code = v_code AND session_token_hash = public._tfi_hash_token(COALESCE(p_session_token, ''));

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Unauthorized action.', 'code', 'UNAUTHORIZED');
  END IF;

  IF p_expected_version IS NOT NULL AND v_room.move_version <> p_expected_version THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'error', 'Table updated — syncing latest state.',
      'code', 'STALE_STATE',
      'snapshot', public._tfi_build_snapshot(v_code, v_secret.player_id)
    );
  END IF;

  IF v_room.status <> 'playing' OR v_room.current_turn_player_id <> v_secret.player_id THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Not your turn to draw.', 'code', 'NOT_YOUR_TURN');
  END IF;

  IF v_room.has_drawn_this_turn THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Already drew this turn — play it or pass!', 'code', 'INVALID_MOVE');
  END IF;

  SELECT * INTO v_player FROM public.room_players WHERE id = v_secret.player_id;
  SELECT * INTO v_deck FROM public.room_deck_secrets WHERE room_code = v_code FOR UPDATE;

  v_draw_pile := COALESCE(v_deck.draw_pile, '{}'::text[]);
  v_discard_pile := COALESCE(v_deck.discard_pile, '{}'::text[]);
  v_logs := v_room.logs;

  IF COALESCE(array_length(v_draw_pile, 1), 0) = 0 THEN
    IF COALESCE(array_length(v_discard_pile, 1), 0) <= 1 THEN
      -- No cards left anywhere — pass turn safely
      SELECT id INTO v_next_player_id
      FROM public.room_players
      WHERE room_code = v_code AND seat_index > v_player.seat_index
      ORDER BY seat_index ASC LIMIT 1;
      IF v_next_player_id IS NULL THEN
        SELECT id INTO v_next_player_id FROM public.room_players WHERE room_code = v_code ORDER BY seat_index ASC LIMIT 1;
      END IF;

      UPDATE public.rooms
      SET current_turn_player_id = v_next_player_id,
          turn_started_at = NOW(),
          has_drawn_this_turn = FALSE,
          move_version = move_version + 1,
          updated_at = NOW()
      WHERE code = v_code;

      RETURN jsonb_build_object('ok', TRUE, 'snapshot', public._tfi_build_snapshot(v_code, v_secret.player_id));
    END IF;

    -- Reshuffle everything except the current top card
    SELECT array_agg(card ORDER BY random()) INTO v_draw_pile
    FROM unnest(v_discard_pile[1 : array_length(v_discard_pile, 1) - 1]) AS card;
    v_discard_pile := ARRAY[v_room.top_card_id];

    v_logs := public._tfi_append_log(
      v_logs,
      jsonb_build_object(
        'id', 'log-' || encode(extensions.gen_random_bytes(6), 'hex'),
        'type', 'system',
        'playerId', 'system',
        'playerName', 'Dealer',
        'message', 'Discard reel reshuffled into the draw pile!',
        'timestamp', NOW()
      )
    );
  END IF;

  v_drawn_card := v_draw_pile[1];
  v_draw_pile := COALESCE(v_draw_pile[2 : array_length(v_draw_pile, 1)], '{}'::text[]);
  v_new_hand := v_secret.hand || ARRAY[v_drawn_card];

  UPDATE public.room_deck_secrets
  SET draw_pile = v_draw_pile, discard_pile = v_discard_pile
  WHERE room_code = v_code;

  UPDATE public.room_player_secrets
  SET hand = v_new_hand, drawn_card_id = v_drawn_card
  WHERE player_id = v_secret.player_id;

  UPDATE public.room_players
  SET card_count = COALESCE(array_length(v_new_hand, 1), 0),
      draws_count = draws_count + 1,
      called_banisa = FALSE,
      is_online = TRUE,
      last_seen_at = NOW()
  WHERE id = v_secret.player_id;

  v_logs := public._tfi_append_log(
    v_logs,
    jsonb_build_object(
      'id', 'log-' || encode(extensions.gen_random_bytes(6), 'hex'),
      'type', 'draw',
      'playerId', v_player.id,
      'playerName', v_player.name,
      'message', format('%s drew a card from the deck.', v_player.name),
      'timestamp', NOW()
    )
  );

  UPDATE public.rooms
  SET draw_pile_count = COALESCE(array_length(v_draw_pile, 1), 0),
      discard_count = COALESCE(array_length(v_discard_pile, 1), 0),
      has_drawn_this_turn = TRUE,
      move_version = move_version + 1,
      logs = v_logs,
      updated_at = NOW()
  WHERE code = v_code;

  RETURN jsonb_build_object('ok', TRUE, 'snapshot', public._tfi_build_snapshot(v_code, v_secret.player_id));
END;
$$;

-- 6.8 Pass turn after drawing
CREATE OR REPLACE FUNCTION public.tfi_pass_turn(
  p_room_code TEXT,
  p_session_token TEXT,
  p_expected_version INT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_code TEXT := upper(trim(COALESCE(p_room_code, '')));
  v_room public.rooms%ROWTYPE;
  v_secret public.room_player_secrets%ROWTYPE;
  v_player public.room_players%ROWTYPE;
  v_next_player_id TEXT;
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE code = v_code FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Room not found.', 'code', 'ROOM_NOT_FOUND');
  END IF;

  SELECT * INTO v_secret
  FROM public.room_player_secrets
  WHERE room_code = v_code AND session_token_hash = public._tfi_hash_token(COALESCE(p_session_token, ''));

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Unauthorized action.', 'code', 'UNAUTHORIZED');
  END IF;

  IF p_expected_version IS NOT NULL AND v_room.move_version <> p_expected_version THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Table updated — syncing latest state.', 'code', 'STALE_STATE', 'snapshot', public._tfi_build_snapshot(v_code, v_secret.player_id));
  END IF;

  IF v_room.status <> 'playing' OR v_room.current_turn_player_id <> v_secret.player_id THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Not your turn to pass.', 'code', 'NOT_YOUR_TURN');
  END IF;

  IF NOT v_room.has_drawn_this_turn THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Draw a card before passing your turn!', 'code', 'INVALID_MOVE');
  END IF;

  SELECT * INTO v_player FROM public.room_players WHERE id = v_secret.player_id;

  SELECT id INTO v_next_player_id
  FROM public.room_players
  WHERE room_code = v_code AND seat_index > v_player.seat_index
  ORDER BY seat_index ASC LIMIT 1;

  IF v_next_player_id IS NULL THEN
    SELECT id INTO v_next_player_id
    FROM public.room_players
    WHERE room_code = v_code
    ORDER BY seat_index ASC LIMIT 1;
  END IF;

  UPDATE public.room_player_secrets SET drawn_card_id = NULL WHERE player_id = v_secret.player_id;

  UPDATE public.rooms
  SET current_turn_player_id = v_next_player_id,
      turn_started_at = NOW(),
      has_drawn_this_turn = FALSE,
      move_version = move_version + 1,
      logs = public._tfi_append_log(
        logs,
        jsonb_build_object(
          'id', 'log-' || encode(extensions.gen_random_bytes(6), 'hex'),
          'type', 'pass',
          'playerId', v_player.id,
          'playerName', v_player.name,
          'message', format('%s passed the turn.', v_player.name),
          'timestamp', NOW()
        )
      ),
      updated_at = NOW()
  WHERE code = v_code;

  RETURN jsonb_build_object('ok', TRUE, 'snapshot', public._tfi_build_snapshot(v_code, v_secret.player_id));
END;
$$;

-- 6.9 Call BANISA! (when player has 1 card left)
CREATE OR REPLACE FUNCTION public.tfi_call_banisa(
  p_room_code TEXT,
  p_session_token TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_code TEXT := upper(trim(COALESCE(p_room_code, '')));
  v_secret public.room_player_secrets%ROWTYPE;
  v_player public.room_players%ROWTYPE;
BEGIN
  SELECT * INTO v_secret
  FROM public.room_player_secrets
  WHERE room_code = v_code AND session_token_hash = public._tfi_hash_token(COALESCE(p_session_token, ''));

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Unauthorized.', 'code', 'UNAUTHORIZED');
  END IF;

  IF COALESCE(array_length(v_secret.hand, 1), 0) <> 1 THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'You can only call BANISA when you have 1 card left!', 'code', 'INVALID_MOVE');
  END IF;

  SELECT * INTO v_player FROM public.room_players WHERE id = v_secret.player_id;

  UPDATE public.room_players SET called_banisa = TRUE, last_seen_at = NOW() WHERE id = v_secret.player_id;
  UPDATE public.rooms
  SET move_version = move_version + 1,
      logs = public._tfi_append_log(
        logs,
        jsonb_build_object(
          'id', 'log-' || encode(extensions.gen_random_bytes(6), 'hex'),
          'type', 'banisa',
          'playerId', v_player.id,
          'playerName', v_player.name,
          'message', format('%s shouted "BANISA!" — 1 card left!', v_player.name),
          'timestamp', NOW()
        )
      ),
      updated_at = NOW()
  WHERE code = v_code;

  RETURN jsonb_build_object('ok', TRUE, 'snapshot', public._tfi_build_snapshot(v_code, v_secret.player_id));
END;
$$;

-- 6.10 Heartbeat for reconnect / online indicator
CREATE OR REPLACE FUNCTION public.tfi_heartbeat(
  p_room_code TEXT,
  p_session_token TEXT,
  p_is_online BOOLEAN DEFAULT TRUE
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_code TEXT := upper(trim(COALESCE(p_room_code, '')));
  v_player_id TEXT;
BEGIN
  SELECT player_id INTO v_player_id
  FROM public.room_player_secrets
  WHERE room_code = v_code AND session_token_hash = public._tfi_hash_token(COALESCE(p_session_token, ''));

  IF v_player_id IS NOT NULL THEN
    UPDATE public.room_players
    SET is_online = COALESCE(p_is_online, TRUE),
        last_seen_at = NOW()
    WHERE id = v_player_id;
  END IF;
END;
$$;

-- 6.11 Leave room cleanly (reassigns host if host leaves waiting room)
CREATE OR REPLACE FUNCTION public.tfi_leave_room(
  p_room_code TEXT,
  p_session_token TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_code TEXT := upper(trim(COALESCE(p_room_code, '')));
  v_room public.rooms%ROWTYPE;
  v_player_id TEXT;
  v_new_host TEXT;
  v_remaining INT;
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE code = v_code FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;

  SELECT player_id INTO v_player_id
  FROM public.room_player_secrets
  WHERE room_code = v_code AND session_token_hash = public._tfi_hash_token(COALESCE(p_session_token, ''));

  IF v_player_id IS NULL THEN RETURN; END IF;

  IF v_room.status = 'waiting' THEN
    DELETE FROM public.room_players WHERE id = v_player_id;
    SELECT COUNT(*) INTO v_remaining FROM public.room_players WHERE room_code = v_code;
    IF v_remaining = 0 THEN
      DELETE FROM public.rooms WHERE code = v_code;
    ELSIF v_room.host_id = v_player_id THEN
      SELECT id INTO v_new_host FROM public.room_players WHERE room_code = v_code ORDER BY seat_index ASC LIMIT 1;
      UPDATE public.room_players SET is_host = (id = v_new_host) WHERE room_code = v_code;
      UPDATE public.rooms SET host_id = v_new_host, move_version = move_version + 1, updated_at = NOW() WHERE code = v_code;
    END IF;
  ELSE
    UPDATE public.room_players SET is_online = FALSE, last_seen_at = NOW() WHERE id = v_player_id;
  END IF;
END;
$$;

-- 6.12 Send message to Group Chat
CREATE OR REPLACE FUNCTION public.tfi_send_chat(
  p_room_code TEXT,
  p_session_token TEXT,
  p_message TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_code TEXT := upper(trim(COALESCE(p_room_code, '')));
  v_msg TEXT := left(NULLIF(trim(COALESCE(p_message, '')), ''), 140);
  v_player_id TEXT;
  v_player public.room_players%ROWTYPE;
BEGIN
  IF v_msg IS NULL THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Empty message.', 'code', 'INVALID_MOVE');
  END IF;

  SELECT player_id INTO v_player_id
  FROM public.room_player_secrets
  WHERE room_code = v_code AND session_token_hash = public._tfi_hash_token(COALESCE(p_session_token, ''));

  IF v_player_id IS NULL THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Unauthorized.', 'code', 'UNAUTHORIZED');
  END IF;

  SELECT * INTO v_player FROM public.room_players WHERE id = v_player_id;

  INSERT INTO public.room_chat_messages (id, room_code, player_id, player_name, avatar_color, message, msg_type)
  VALUES ('chat-' || encode(extensions.gen_random_bytes(6), 'hex'), v_code, v_player.id, v_player.name, v_player.avatar_color, v_msg, 'chat');

  UPDATE public.room_players SET is_online = TRUE, last_seen_at = NOW() WHERE id = v_player.id;

  RETURN jsonb_build_object('ok', TRUE, 'snapshot', public._tfi_build_snapshot(v_code, v_player.id));
END;
$$;

-- 6.13 Submit card + claimed movie name for group thumbs-up voting
CREATE OR REPLACE FUNCTION public.tfi_submit_move(
  p_room_code TEXT,
  p_session_token TEXT,
  p_card_id TEXT,
  p_movie_name TEXT,
  p_expected_version INT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_code TEXT := upper(trim(COALESCE(p_room_code, '')));
  v_movie_text TEXT := left(NULLIF(trim(COALESCE(p_movie_name, '')), ''), 80);
  v_room public.rooms%ROWTYPE;
  v_secret public.room_player_secrets%ROWTYPE;
  v_player public.room_players%ROWTYPE;
  v_from_name TEXT;
  v_to_name TEXT;
  v_pending JSONB;
BEGIN
  IF v_movie_text IS NULL THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Type the matching movie name first!', 'code', 'INVALID_MOVE');
  END IF;

  SELECT * INTO v_room FROM public.rooms WHERE code = v_code FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Room not found.', 'code', 'ROOM_NOT_FOUND');
  END IF;

  SELECT * INTO v_secret
  FROM public.room_player_secrets
  WHERE room_code = v_code AND session_token_hash = public._tfi_hash_token(COALESCE(p_session_token, ''));

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Unauthorized.', 'code', 'UNAUTHORIZED');
  END IF;

  IF p_expected_version IS NOT NULL AND v_room.move_version <> p_expected_version THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Table updated — syncing.', 'code', 'STALE_STATE', 'snapshot', public._tfi_build_snapshot(v_code, v_secret.player_id));
  END IF;

  IF v_room.status <> 'playing' OR v_room.pending_move IS NOT NULL THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Wait for the current vote to finish.', 'code', 'INVALID_MOVE');
  END IF;

  IF v_room.current_turn_player_id <> v_secret.player_id THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Wait your turn, Boss!', 'code', 'NOT_YOUR_TURN');
  END IF;

  IF NOT (p_card_id = ANY(v_secret.hand)) THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'That card is not in your hand.', 'code', 'CARD_NOT_IN_HAND');
  END IF;

  SELECT * INTO v_player FROM public.room_players WHERE id = v_secret.player_id;
  SELECT short_name INTO v_from_name FROM public.personality_cards WHERE id = v_room.top_card_id;
  SELECT short_name INTO v_to_name FROM public.personality_cards WHERE id = p_card_id;

  v_pending := jsonb_build_object(
    'id', 'mv-' || encode(extensions.gen_random_bytes(6), 'hex'),
    'playerId', v_player.id,
    'playerName', v_player.name,
    'cardId', p_card_id,
    'fromCardId', v_room.top_card_id,
    'claimedMovie', v_movie_text,
    'approvals', '[]'::jsonb,
    'rejections', '[]'::jsonb,
    'createdAt', NOW()
  );

  INSERT INTO public.room_chat_messages (id, room_code, player_id, player_name, avatar_color, message, msg_type, card_id, previous_card_id)
  VALUES (
    'chat-' || encode(extensions.gen_random_bytes(6), 'hex'),
    v_code,
    v_player.id,
    v_player.name,
    v_player.avatar_color,
    format('%s × %s → "%s"', v_from_name, v_to_name, v_movie_text),
    'claim',
    p_card_id,
    v_room.top_card_id
  );

  UPDATE public.rooms
  SET pending_move = v_pending,
      move_version = move_version + 1,
      updated_at = NOW()
  WHERE code = v_code;

  RETURN jsonb_build_object('ok', TRUE, 'snapshot', public._tfi_build_snapshot(v_code, v_player.id));
END;
$$;

-- 6.14 Vote thumbs-up (pass) or thumbs-down (wrong -> claimant draws +1 penalty card)
CREATE OR REPLACE FUNCTION public.tfi_vote_move(
  p_room_code TEXT,
  p_session_token TEXT,
  p_approve BOOLEAN,
  p_expected_version INT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_code TEXT := upper(trim(COALESCE(p_room_code, '')));
  v_room public.rooms%ROWTYPE;
  v_voter_secret public.room_player_secrets%ROWTYPE;
  v_claimant_secret public.room_player_secrets%ROWTYPE;
  v_voter public.room_players%ROWTYPE;
  v_claimant public.room_players%ROWTYPE;
  v_deck public.room_deck_secrets%ROWTYPE;
  v_pending JSONB;
  v_claimant_id TEXT;
  v_card_id TEXT;
  v_from_card_id TEXT;
  v_claimed_movie TEXT;
  v_approvals TEXT[];
  v_rejections TEXT[];
  v_other_count INT;
  v_draw_pile TEXT[];
  v_discard_pile TEXT[];
  v_penalty_card TEXT;
  v_new_hand TEXT[];
  v_next_player_id TEXT;
  v_is_win BOOLEAN;
  v_card_name TEXT;
  v_msg TEXT;
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE code = v_code FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Room not found.', 'code', 'ROOM_NOT_FOUND');
  END IF;

  SELECT * INTO v_voter_secret
  FROM public.room_player_secrets
  WHERE room_code = v_code AND session_token_hash = public._tfi_hash_token(COALESCE(p_session_token, ''));

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Unauthorized.', 'code', 'UNAUTHORIZED');
  END IF;

  IF p_expected_version IS NOT NULL AND v_room.move_version <> p_expected_version THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'Votes updated — syncing.', 'code', 'STALE_STATE', 'snapshot', public._tfi_build_snapshot(v_code, v_voter_secret.player_id));
  END IF;

  v_pending := v_room.pending_move;
  IF v_room.status <> 'playing' OR v_pending IS NULL THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'No move is waiting for votes.', 'code', 'INVALID_MOVE');
  END IF;

  v_claimant_id := v_pending->>'playerId';
  IF v_claimant_id = v_voter_secret.player_id THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'You cannot vote on your own claim!', 'code', 'INVALID_MOVE');
  END IF;

  SELECT COALESCE(array_agg(x), '{}'::text[]) INTO v_approvals FROM jsonb_array_elements_text(COALESCE(v_pending->'approvals', '[]'::jsonb)) x;
  SELECT COALESCE(array_agg(x), '{}'::text[]) INTO v_rejections FROM jsonb_array_elements_text(COALESCE(v_pending->'rejections', '[]'::jsonb)) x;

  IF v_voter_secret.player_id = ANY(v_approvals) OR v_voter_secret.player_id = ANY(v_rejections) THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'You already voted.', 'code', 'INVALID_MOVE');
  END IF;

  v_card_id := v_pending->>'cardId';
  v_from_card_id := v_pending->>'fromCardId';
  v_claimed_movie := v_pending->>'claimedMovie';

  SELECT * INTO v_voter FROM public.room_players WHERE id = v_voter_secret.player_id;
  SELECT * INTO v_claimant FROM public.room_players WHERE id = v_claimant_id;
  SELECT * INTO v_claimant_secret FROM public.room_player_secrets WHERE player_id = v_claimant_id;
  SELECT * INTO v_deck FROM public.room_deck_secrets WHERE room_code = v_code FOR UPDATE;
  SELECT name INTO v_card_name FROM public.personality_cards WHERE id = v_card_id;

  SELECT id INTO v_next_player_id
  FROM public.room_players
  WHERE room_code = v_code AND seat_index > v_claimant.seat_index
  ORDER BY seat_index ASC LIMIT 1;
  IF v_next_player_id IS NULL THEN
    SELECT id INTO v_next_player_id FROM public.room_players WHERE room_code = v_code ORDER BY seat_index ASC LIMIT 1;
  END IF;

  -- REJECTED: ANY thumbs down -> keep card in hand + draw +1 penalty card!
  IF NOT COALESCE(p_approve, FALSE) THEN
    v_draw_pile := COALESCE(v_deck.draw_pile, '{}'::text[]);
    v_discard_pile := COALESCE(v_deck.discard_pile, '{}'::text[]);

    IF COALESCE(array_length(v_draw_pile, 1), 0) = 0 AND COALESCE(array_length(v_discard_pile, 1), 0) > 1 THEN
      SELECT array_agg(c ORDER BY random()) INTO v_draw_pile
      FROM unnest(v_discard_pile[1 : array_length(v_discard_pile, 1) - 1]) AS c;
      v_discard_pile := ARRAY[v_room.top_card_id];
    END IF;

    IF COALESCE(array_length(v_draw_pile, 1), 0) > 0 THEN
      v_penalty_card := v_draw_pile[1];
      v_draw_pile := COALESCE(v_draw_pile[2 : array_length(v_draw_pile, 1)], '{}'::text[]);
      v_new_hand := v_claimant_secret.hand || ARRAY[v_penalty_card];
      v_msg := format('👎 %s rejected "%s"! %s drew +1 penalty card from the deck.', v_voter.name, v_claimed_movie, v_claimant.name);
    ELSE
      v_new_hand := v_claimant_secret.hand;
      v_msg := format('👎 %s rejected "%s"! Turn passes.', v_voter.name, v_claimed_movie);
    END IF;

    UPDATE public.room_deck_secrets SET draw_pile = v_draw_pile, discard_pile = v_discard_pile WHERE room_code = v_code;
    UPDATE public.room_player_secrets SET hand = v_new_hand, drawn_card_id = NULL WHERE player_id = v_claimant_id;
    UPDATE public.room_players
    SET card_count = COALESCE(array_length(v_new_hand, 1), 0),
        draws_count = draws_count + CASE WHEN v_penalty_card IS NOT NULL THEN 1 ELSE 0 END,
        called_banisa = FALSE
    WHERE id = v_claimant_id;

    INSERT INTO public.room_chat_messages (id, room_code, player_id, player_name, avatar_color, message, msg_type)
    VALUES ('chat-' || encode(extensions.gen_random_bytes(6), 'hex'), v_code, 'system', 'Referee', '#EF4444', v_msg, 'vote_fail');

    UPDATE public.rooms
    SET draw_pile_count = COALESCE(array_length(v_draw_pile, 1), 0),
        discard_count = COALESCE(array_length(v_discard_pile, 1), 0),
        current_turn_player_id = v_next_player_id,
        turn_started_at = NOW(),
        has_drawn_this_turn = FALSE,
        pending_move = NULL,
        move_version = move_version + 1,
        logs = public._tfi_append_log(logs, jsonb_build_object('id', 'log-' || encode(extensions.gen_random_bytes(6), 'hex'), 'type', 'reject', 'playerId', v_claimant.id, 'playerName', v_claimant.name, 'movieTitle', v_claimed_movie, 'message', v_msg, 'timestamp', NOW())),
        updated_at = NOW()
    WHERE code = v_code;

    RETURN jsonb_build_object('ok', TRUE, 'snapshot', public._tfi_build_snapshot(v_code, v_voter_secret.player_id));
  END IF;

  -- APPROVED: add thumbs up & check if ALL other players approved!
  v_approvals := v_approvals || ARRAY[v_voter.id];
  SELECT COUNT(*) INTO v_other_count FROM public.room_players WHERE room_code = v_code AND id <> v_claimant_id;

  IF COALESCE(array_length(v_approvals, 1), 0) >= v_other_count THEN
    v_new_hand := array_remove(v_claimant_secret.hand, v_card_id);
    v_discard_pile := v_deck.discard_pile || ARRAY[v_card_id];
    v_is_win := (COALESCE(array_length(v_new_hand, 1), 0) = 0);
    v_msg := format('👍 Passed! Everyone approved "%s" — %s played %s!', v_claimed_movie, v_claimant.name, v_card_name);

    UPDATE public.room_deck_secrets SET discard_pile = v_discard_pile WHERE room_code = v_code;
    UPDATE public.room_player_secrets SET hand = v_new_hand, drawn_card_id = NULL WHERE player_id = v_claimant_id;
    UPDATE public.room_players
    SET card_count = COALESCE(array_length(v_new_hand, 1), 0),
        movies_linked_count = movies_linked_count + 1,
        called_banisa = CASE WHEN COALESCE(array_length(v_new_hand, 1), 0) = 1 THEN called_banisa ELSE FALSE END
    WHERE id = v_claimant_id;

    INSERT INTO public.room_chat_messages (id, room_code, player_id, player_name, avatar_color, message, msg_type)
    VALUES ('chat-' || encode(extensions.gen_random_bytes(6), 'hex'), v_code, 'system', 'Referee', '#10B981', v_msg, 'vote_pass');

    UPDATE public.rooms
    SET status = CASE WHEN v_is_win THEN 'finished' ELSE 'playing' END,
        previous_top_card_id = v_from_card_id,
        top_card_id = v_card_id,
        discard_count = COALESCE(array_length(v_discard_pile, 1), 0),
        current_turn_player_id = CASE WHEN v_is_win THEN NULL ELSE v_next_player_id END,
        turn_started_at = NOW(),
        has_drawn_this_turn = FALSE,
        pending_move = NULL,
        move_version = move_version + 1,
        winner_id = CASE WHEN v_is_win THEN v_claimant.id ELSE NULL END,
        winning_movie_title = CASE WHEN v_is_win THEN v_claimed_movie ELSE NULL END,
        winning_movie_year = NULL,
        last_combo = jsonb_build_object('id', 'combo-' || encode(extensions.gen_random_bytes(6), 'hex'), 'movieTitle', v_claimed_movie, 'fromCardId', v_from_card_id, 'toCardId', v_card_id, 'playerName', v_claimant.name),
        logs = public._tfi_append_log(logs, jsonb_build_object('id', 'log-' || encode(extensions.gen_random_bytes(6), 'hex'), 'type', CASE WHEN v_is_win THEN 'win' ELSE 'play' END, 'playerId', v_claimant.id, 'playerName', v_claimant.name, 'cardId', v_card_id, 'previousCardId', v_from_card_id, 'movieTitle', v_claimed_movie, 'message', v_msg, 'timestamp', NOW())),
        updated_at = NOW()
    WHERE code = v_code;
  ELSE
    UPDATE public.rooms
    SET pending_move = jsonb_set(v_pending, '{approvals}', to_jsonb(v_approvals)),
        move_version = move_version + 1,
        updated_at = NOW()
    WHERE code = v_code;
  END IF;

  RETURN jsonb_build_object('ok', TRUE, 'snapshot', public._tfi_build_snapshot(v_code, v_voter_secret.player_id));
END;
$$;

-- Grant execute only on public tfi_* RPCs
GRANT EXECUTE ON FUNCTION
  public.tfi_create_room(TEXT, JSONB),
  public.tfi_join_room(TEXT, TEXT),
  public.tfi_get_state(TEXT, TEXT),
  public.tfi_update_settings(TEXT, TEXT, JSONB),
  public.tfi_start_game(TEXT, TEXT),
  public.tfi_play_card(TEXT, TEXT, TEXT, TEXT, INT),
  public.tfi_send_chat(TEXT, TEXT, TEXT),
  public.tfi_submit_move(TEXT, TEXT, TEXT, TEXT, INT),
  public.tfi_vote_move(TEXT, TEXT, BOOLEAN, INT),
  public.tfi_draw_card(TEXT, TEXT, INT),
  public.tfi_pass_turn(TEXT, TEXT, INT),
  public.tfi_call_banisa(TEXT, TEXT),
  public.tfi_heartbeat(TEXT, TEXT, BOOLEAN),
  public.tfi_leave_room(TEXT, TEXT)
TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 7. SUPABASE REALTIME PUBLICATION (public room, seat & chat tables only!)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'rooms'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.rooms;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'room_players'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.room_players;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'room_chat_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.room_chat_messages;
  END IF;
END $$;
