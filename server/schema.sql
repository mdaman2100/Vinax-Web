-- Vinxa Live — Postgres schema (Supabase / Neon / local Postgres compatible)
-- Run with: npm run db:migrate

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL DEFAULT 'Untitled meeting',
  created_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  duration_ms integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'recording', -- recording | processing | ready | failed
  summary text,
  decisions jsonb NOT NULL DEFAULT '[]'::jsonb,
  topics jsonb NOT NULL DEFAULT '[]'::jsonb,
  share_slug text UNIQUE,
  source_mode text NOT NULL DEFAULT 'mic', -- mic | tab | mic_tab
  language text NOT NULL DEFAULT 'en',
  speaker_names jsonb NOT NULL DEFAULT '{}'::jsonb,
  owner_token_hash text NOT NULL,
  llm_error text
);

CREATE INDEX IF NOT EXISTS idx_meetings_created ON meetings (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_meetings_owner ON meetings (owner_token_hash);
CREATE INDEX IF NOT EXISTS idx_meetings_title_trgm ON meetings USING gin (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_meetings_summary_trgm ON meetings USING gin (summary gin_trgm_ops);

CREATE TABLE IF NOT EXISTS segments (
  id bigserial PRIMARY KEY,
  meeting_id uuid NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  speaker text NOT NULL, -- speaker index as text: "1", "2", ...
  text text NOT NULL,
  start_ms integer NOT NULL DEFAULT 0,
  end_ms integer NOT NULL DEFAULT 0,
  -- 'simple' config: no stemming, works with Hinglish/Hindi/mixed text
  tsv tsvector GENERATED ALWAYS AS (to_tsvector('simple', text)) STORED
);

CREATE INDEX IF NOT EXISTS idx_segments_meeting ON segments (meeting_id, start_ms);
CREATE INDEX IF NOT EXISTS idx_segments_tsv ON segments USING gin (tsv);
CREATE INDEX IF NOT EXISTS idx_segments_text_trgm ON segments USING gin (text gin_trgm_ops);

CREATE TABLE IF NOT EXISTS action_items (
  id bigserial PRIMARY KEY,
  meeting_id uuid NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  task text NOT NULL,
  owner text NOT NULL DEFAULT 'Unassigned',
  due text,
  done boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_action_items_meeting ON action_items (meeting_id);

CREATE TABLE IF NOT EXISTS highlights (
  id bigserial PRIMARY KEY,
  meeting_id uuid NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  at_ms integer NOT NULL DEFAULT 0,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_highlights_meeting ON highlights (meeting_id, at_ms);
