CREATE TABLE IF NOT EXISTS public.profiles (id uuid PRIMARY KEY, display_name text NOT NULL DEFAULT '', avatar_url text, updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS profiles_read_own ON public.profiles;
CREATE POLICY profiles_read_own ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid());
DROP POLICY IF EXISTS profiles_insert_own ON public.profiles;
CREATE POLICY profiles_insert_own ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = auth.uid());
DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE TABLE IF NOT EXISTS public.ai_pause_state (id text PRIMARY KEY, kind text NOT NULL, message text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.ai_pause_state TO service_role;
ALTER TABLE public.ai_pause_state ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN CREATE TYPE public.app_role AS ENUM ('admin','user'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
DROP POLICY IF EXISTS user_roles_read_own ON public.user_roles;
CREATE POLICY user_roles_read_own ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE TABLE IF NOT EXISTS public.memory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL,
  title text NOT NULL,
  category text NOT NULL DEFAULT 'General',
  subject text NOT NULL DEFAULT '',
  chapter text NOT NULL DEFAULT '',
  content text NOT NULL DEFAULT '',
  source_url text,
  file_path text,
  mime text,
  tracker_type text CHECK (tracker_type IN ('mistake','good_habit','bad_habit')),
  frequency integer NOT NULL DEFAULT 1,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT memory_items_kind_check CHECK (kind IN ('note','link','file','tracker','fact','assertion_reason','insight','teacher_question','mistake_question','flashcard','active_recall','pyq','fyq'))
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.memory_items TO authenticated;
GRANT ALL ON public.memory_items TO service_role;
ALTER TABLE public.memory_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS memory_admin_all ON public.memory_items;
CREATE POLICY memory_admin_all ON public.memory_items FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS agent_memory_admin_select ON storage.objects;
CREATE POLICY agent_memory_admin_select ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'agent-memory' AND public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS agent_memory_admin_insert ON storage.objects;
CREATE POLICY agent_memory_admin_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'agent-memory' AND public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS agent_memory_admin_delete ON storage.objects;
CREATE POLICY agent_memory_admin_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'agent-memory' AND public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS agent_memory_admin_update ON storage.objects;
CREATE POLICY agent_memory_admin_update ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'agent-memory' AND public.has_role(auth.uid(), 'admin'));
CREATE TABLE IF NOT EXISTS public.agent_settings (
  id text PRIMARY KEY DEFAULT 'main' CHECK (id = 'main'),
  brain text NOT NULL DEFAULT '',
  quiz_timer_seconds integer NOT NULL DEFAULT 0 CHECK (quiz_timer_seconds BETWEEN 0 AND 600),
  default_mode text NOT NULL DEFAULT 'solve' CHECK (default_mode IN ('solve','quiz')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.agent_settings TO authenticated;
GRANT ALL ON public.agent_settings TO service_role;
ALTER TABLE public.agent_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS agent_settings_admin_all ON public.agent_settings;
CREATE POLICY agent_settings_admin_all ON public.agent_settings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
INSERT INTO public.agent_settings (id) VALUES ('main') ON CONFLICT DO NOTHING;

REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
ALTER TABLE public.memory_items DROP CONSTRAINT memory_items_kind_check;
ALTER TABLE public.memory_items ADD CONSTRAINT memory_items_kind_check CHECK (kind = ANY (ARRAY['note','link','file','tracker','fact','assertion_reason','insight','teacher_question','mistake_question','flashcard','active_recall','pyq','fyq','wisdom']));
CREATE TABLE public.voice_calls (
 id uuid PRIMARY KEY,
 session_id text,
 voice text NOT NULL DEFAULT '',
 accent text NOT NULL DEFAULT '',
 quiz boolean NOT NULL DEFAULT false,
 search boolean NOT NULL DEFAULT false,
 documents jsonb NOT NULL DEFAULT '[]'::jsonb,
 status text NOT NULL DEFAULT 'starting',
 confirmed_seconds double precision,
 finalized boolean NOT NULL DEFAULT false,
 answer_count integer NOT NULL DEFAULT 0,
 search_count integer NOT NULL DEFAULT 0,
 credit_total numeric,
 last_error text,
 ended_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.voice_calls TO authenticated;
GRANT ALL ON public.voice_calls TO service_role;
ALTER TABLE public.voice_calls ENABLE ROW LEVEL SECURITY;
CREATE POLICY voice_calls_admin_read ON public.voice_calls FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE INDEX voice_calls_created_idx ON public.voice_calls(created_at DESC);
CREATE FUNCTION public.touch_voice_call() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;
CREATE TRIGGER voice_calls_updated BEFORE UPDATE ON public.voice_calls FOR EACH ROW EXECUTE FUNCTION public.touch_voice_call();
-- Vedantu batch mirror: admin-readable copy of the owner's Vedantu courses, classes, notes, tests and sync status.
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TABLE public.vedantu_courses (
  enrollment_id text PRIMARY KEY,
  bundle_id text NOT NULL,
  classroom_id text NOT NULL,
  title text NOT NULL,
  course_type text NOT NULL DEFAULT 'COURSE',
  language text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'ACTIVE',
  valid_till timestamptz,
  banner_url text,
  batches jsonb NOT NULL DEFAULT '[]'::jsonb,
  stats jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_accessed_at timestamptz,
  synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.vedantu_courses TO authenticated;
GRANT ALL ON public.vedantu_courses TO service_role;
ALTER TABLE public.vedantu_courses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read Vedantu courses" ON public.vedantu_courses FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER vedantu_courses_touch BEFORE UPDATE ON public.vedantu_courses FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.vedantu_classes (
  enrollment_id text NOT NULL REFERENCES public.vedantu_courses(enrollment_id) ON DELETE CASCADE,
  session_id text NOT NULL,
  batch_id text NOT NULL DEFAULT '',
  subject text NOT NULL DEFAULT '',
  chapter text NOT NULL DEFAULT '',
  title text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  teacher text NOT NULL DEFAULT '',
  starts_at timestamptz,
  ends_at timestamptz,
  attended_seconds integer NOT NULL DEFAULT 0,
  has_notes_pdf boolean NOT NULL DEFAULT false,
  has_smart_notes boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (enrollment_id, session_id)
);
CREATE INDEX vedantu_classes_starts_idx ON public.vedantu_classes (starts_at);
CREATE INDEX vedantu_classes_session_idx ON public.vedantu_classes (session_id);
GRANT SELECT ON public.vedantu_classes TO authenticated;
GRANT ALL ON public.vedantu_classes TO service_role;
ALTER TABLE public.vedantu_classes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read Vedantu classes" ON public.vedantu_classes FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER vedantu_classes_touch BEFORE UPDATE ON public.vedantu_classes FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.vedantu_class_notes (
  session_id text PRIMARY KEY,
  title text NOT NULL DEFAULT '',
  markdown text NOT NULL DEFAULT '',
  sections integer NOT NULL DEFAULT 0,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.vedantu_class_notes TO authenticated;
GRANT ALL ON public.vedantu_class_notes TO service_role;
ALTER TABLE public.vedantu_class_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read Vedantu class notes" ON public.vedantu_class_notes FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER vedantu_class_notes_touch BEFORE UPDATE ON public.vedantu_class_notes FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.vedantu_tests (
  enrollment_id text NOT NULL REFERENCES public.vedantu_courses(enrollment_id) ON DELETE CASCADE,
  content_id text NOT NULL,
  test_id text NOT NULL DEFAULT '',
  title text NOT NULL DEFAULT '',
  subjects text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'upcoming',
  content_state text NOT NULL DEFAULT '',
  opens_at timestamptz,
  closes_at timestamptz,
  result_at timestamptz,
  attempted_at timestamptz,
  duration_minutes integer,
  total_marks numeric,
  marks numeric,
  questions integer,
  result_url text,
  test_url text,
  series text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (enrollment_id, content_id)
);
CREATE INDEX vedantu_tests_opens_idx ON public.vedantu_tests (opens_at);
GRANT SELECT ON public.vedantu_tests TO authenticated;
GRANT ALL ON public.vedantu_tests TO service_role;
ALTER TABLE public.vedantu_tests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read Vedantu tests" ON public.vedantu_tests FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER vedantu_tests_touch BEFORE UPDATE ON public.vedantu_tests FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.vedantu_sync_state (
  id text PRIMARY KEY DEFAULT 'main',
  status text NOT NULL DEFAULT 'idle',
  lease_id uuid,
  lease_until timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  message text NOT NULL DEFAULT '',
  counts jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.vedantu_sync_state TO authenticated;
GRANT ALL ON public.vedantu_sync_state TO service_role;
ALTER TABLE public.vedantu_sync_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read Vedantu sync state" ON public.vedantu_sync_state FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER vedantu_sync_state_touch BEFORE UPDATE ON public.vedantu_sync_state FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
INSERT INTO public.vedantu_sync_state (id) VALUES ('main') ON CONFLICT (id) DO NOTHING;
DELETE FROM public.ai_pause_state WHERE id = 'workspace' AND kind = 'credits';
create table if not exists public.ncert_snippets (id uuid primary key default gen_random_uuid(), chapter_key text not null, topic text not null, content text not null, source_url text, verified boolean not null default false, created_at timestamptz not null default now()); create unique index if not exists ncert_snippets_chapter_topic on public.ncert_snippets (chapter_key, topic); alter table public.ncert_snippets enable row level security; drop policy if exists ncert_snippets_read on public.ncert_snippets; create policy ncert_snippets_read on public.ncert_snippets for select to anon using (true);
grant select on public.ncert_snippets to anon; grant select on public.ncert_snippets to authenticated; grant all on public.ncert_snippets to service_role;
REVOKE ALL ON public.agent_settings, public.ai_pause_state, public.memory_items, public.ncert_snippets, public.profiles, public.user_roles, public.vedantu_class_notes, public.vedantu_classes, public.vedantu_courses, public.vedantu_sync_state, public.vedantu_tests, public.voice_calls FROM anon, authenticated;

GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT ON public.user_roles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.memory_items TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.agent_settings TO authenticated;
GRANT SELECT ON public.voice_calls, public.vedantu_courses, public.vedantu_classes, public.vedantu_class_notes, public.vedantu_tests, public.vedantu_sync_state TO authenticated;
GRANT SELECT ON public.ncert_snippets TO anon, authenticated;

GRANT ALL ON public.agent_settings, public.ai_pause_state, public.memory_items, public.ncert_snippets, public.profiles, public.user_roles, public.vedantu_class_notes, public.vedantu_classes, public.vedantu_courses, public.vedantu_sync_state, public.vedantu_tests, public.voice_calls TO service_role;

REVOKE EXECUTE ON FUNCTION public.touch_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.touch_voice_call() FROM PUBLIC, anon, authenticated;
CREATE TABLE IF NOT EXISTS public.ai_provider_keys (
  provider text PRIMARY KEY CHECK (provider ~ '^[a-z0-9_-]{2,32}$'),
  ciphertext text NOT NULL,
  iv text NOT NULL,
  key_version smallint NOT NULL DEFAULT 1,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_check_at timestamptz,
  last_check_ok boolean,
  last_check_note text
);
REVOKE ALL ON public.ai_provider_keys FROM anon, authenticated;
GRANT ALL ON public.ai_provider_keys TO service_role;
ALTER TABLE public.ai_provider_keys ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.agent_lessons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  problem text NOT NULL DEFAULT '',
  guidance text NOT NULL,
  subject text NOT NULL DEFAULT '',
  example text NOT NULL DEFAULT '',
  fingerprint text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','retired')),
  seen_count integer NOT NULL DEFAULT 1,
  shown_ok integer NOT NULL DEFAULT 0,
  shown_stuck integer NOT NULL DEFAULT 0,
  held_ok integer NOT NULL DEFAULT 0,
  held_stuck integer NOT NULL DEFAULT 0,
  last_matched_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agent_lessons TO authenticated;
GRANT ALL ON public.agent_lessons TO service_role;
ALTER TABLE public.agent_lessons ENABLE ROW LEVEL SECURITY;
CREATE POLICY agent_lessons_admin_all ON public.agent_lessons FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER agent_lessons_updated BEFORE UPDATE ON public.agent_lessons FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.agent_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL,
  tool text NOT NULL DEFAULT '',
  message text NOT NULL,
  fingerprint text NOT NULL UNIQUE,
  count integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')),
  first_seen timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agent_feedback TO authenticated;
GRANT ALL ON public.agent_feedback TO service_role;
ALTER TABLE public.agent_feedback ENABLE ROW LEVEL SECURITY;
CREATE POLICY agent_feedback_admin_all ON public.agent_feedback FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.agent_daily_stats (
  day date PRIMARY KEY,
  turns integer NOT NULL DEFAULT 0,
  stuck integer NOT NULL DEFAULT 0,
  recovered integer NOT NULL DEFAULT 0
);
GRANT SELECT ON public.agent_daily_stats TO authenticated;
GRANT ALL ON public.agent_daily_stats TO service_role;
ALTER TABLE public.agent_daily_stats ENABLE ROW LEVEL SECURITY;
CREATE POLICY agent_daily_stats_admin_read ON public.agent_daily_stats FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- One call per tutor turn: daily counters, lesson relevance and outcome of the previous turn's lessons.
CREATE OR REPLACE FUNCTION public.agent_lesson_turn(_matched uuid[], _prev uuid[], _held boolean, _stuck boolean, _recovered boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO agent_daily_stats(day, turns, stuck, recovered)
  VALUES ((now() AT TIME ZONE 'Asia/Kolkata')::date, 1, CASE WHEN _stuck THEN 1 ELSE 0 END, CASE WHEN _recovered THEN 1 ELSE 0 END)
  ON CONFLICT (day) DO UPDATE SET turns = agent_daily_stats.turns + 1,
    stuck = agent_daily_stats.stuck + EXCLUDED.stuck, recovered = agent_daily_stats.recovered + EXCLUDED.recovered;
  IF coalesce(array_length(_matched, 1), 0) > 0 THEN
    UPDATE agent_lessons SET last_matched_at = now() WHERE id = ANY(_matched) AND status = 'active';
  END IF;
  IF coalesce(array_length(_prev, 1), 0) > 0 THEN
    UPDATE agent_lessons SET
      shown_ok = shown_ok + CASE WHEN NOT _held AND NOT _stuck THEN 1 ELSE 0 END,
      shown_stuck = shown_stuck + CASE WHEN NOT _held AND _stuck THEN 1 ELSE 0 END,
      held_ok = held_ok + CASE WHEN _held AND NOT _stuck THEN 1 ELSE 0 END,
      held_stuck = held_stuck + CASE WHEN _held AND _stuck THEN 1 ELSE 0 END
    WHERE id = ANY(_prev) AND status = 'active';
  END IF;
END $$;

-- Similar problems share a fingerprint; repeats raise seen_count instead of adding rows.
CREATE OR REPLACE FUNCTION public.agent_note_lesson(_problem text, _guidance text, _subject text, _example text, _fingerprint text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO agent_lessons(problem, guidance, subject, example, fingerprint)
  VALUES (left(_problem, 400), left(_guidance, 600), left(_subject, 40), left(_example, 1500), _fingerprint)
  ON CONFLICT (fingerprint) DO UPDATE SET seen_count = agent_lessons.seen_count + 1;
END $$;

CREATE OR REPLACE FUNCTION public.agent_note_feedback(_category text, _tool text, _message text, _fingerprint text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO agent_feedback(category, tool, message, fingerprint)
  VALUES (left(_category, 40), left(_tool, 60), left(_message, 800), _fingerprint)
  ON CONFLICT (fingerprint) DO UPDATE SET count = agent_feedback.count + 1, last_seen = now(), status = 'open', message = EXCLUDED.message;
END $$;

REVOKE ALL ON FUNCTION public.agent_lesson_turn(uuid[], uuid[], boolean, boolean, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.agent_note_lesson(text, text, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.agent_note_feedback(text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.agent_lesson_turn(uuid[], uuid[], boolean, boolean, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.agent_note_lesson(text, text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.agent_note_feedback(text, text, text, text) TO service_role;
