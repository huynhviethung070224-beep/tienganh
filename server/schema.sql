CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('tutor', 'student')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS classrooms (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
  school_name TEXT NOT NULL DEFAULT '',
  book_name TEXT NOT NULL DEFAULT '',
  words_per_session INTEGER NOT NULL DEFAULT 4,
  session_minutes INTEGER NOT NULL DEFAULT 12,
  review_intervals TEXT NOT NULL DEFAULT '1,3,7,14,30',
  tutor_self TEXT NOT NULL DEFAULT 'Anh',
  student_self TEXT NOT NULL DEFAULT 'Em',
  tutor_calls_student TEXT NOT NULL DEFAULT 'em',
  student_calls_tutor TEXT NOT NULL DEFAULT 'anh',
  survey_enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS memberships (
  classroom_id TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('tutor', 'student')),
  PRIMARY KEY (classroom_id, user_id)
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS password_resets (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  used_at TEXT
);

CREATE TABLE IF NOT EXISTS invites (
  token TEXT PRIMARY KEY,
  classroom_id TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  used_by TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS collections (
  id TEXT PRIMARY KEY,
  classroom_id TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  book_name TEXT NOT NULL DEFAULT '',
  unit_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS senses (
  id TEXT PRIMARY KEY,
  classroom_id TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  collection_id TEXT REFERENCES collections(id) ON DELETE SET NULL,
  lemma TEXT NOT NULL,
  pos TEXT NOT NULL DEFAULT '',
  meaning_vi TEXT NOT NULL,
  pronunciation TEXT NOT NULL DEFAULT '',
  example_en TEXT NOT NULL DEFAULT '',
  example_vi TEXT NOT NULL DEFAULT '',
  collocation TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  variants_json TEXT NOT NULL DEFAULT '[]',
  past_form TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'manual',
  status TEXT NOT NULL DEFAULT 'approved',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS suggestions (
  id TEXT PRIMARY KEY,
  classroom_id TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lemma TEXT NOT NULL,
  sentence TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS encounters (
  id TEXT PRIMARY KEY,
  classroom_id TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  sense_id TEXT REFERENCES senses(id) ON DELETE SET NULL,
  lemma TEXT NOT NULL,
  sentence TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lessons (
  id TEXT PRIMARY KEY,
  classroom_id TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  unit_name TEXT NOT NULL DEFAULT '',
  goal TEXT NOT NULL DEFAULT '',
  available_on TEXT NOT NULL,
  status TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'lesson',
  mode TEXT NOT NULL DEFAULT 'study',
  passage TEXT NOT NULL DEFAULT '',
  content_source TEXT NOT NULL DEFAULT 'manual',
  parent_lesson_id TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  snapshot_json TEXT NOT NULL DEFAULT '[]',
  source_image_id TEXT,
  test_date TEXT NOT NULL DEFAULT '',
  idempotency_key TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  submitted_at TEXT,
  reviewed_at TEXT,
  review_note TEXT NOT NULL DEFAULT ''
);

CREATE UNIQUE INDEX IF NOT EXISTS lessons_idem ON lessons(classroom_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS lessons_by_day ON lessons(classroom_id, available_on, status);

CREATE TABLE IF NOT EXISTS lesson_items (
  id TEXT PRIMARY KEY,
  lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  sense_id TEXT REFERENCES senses(id) ON DELETE SET NULL,
  position INTEGER NOT NULL,
  lemma TEXT NOT NULL,
  pos TEXT NOT NULL DEFAULT '',
  meaning_vi TEXT NOT NULL DEFAULT '',
  example_en TEXT NOT NULL DEFAULT '',
  example_vi TEXT NOT NULL DEFAULT '',
  collocation TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  pronunciation TEXT NOT NULL DEFAULT '',
  variants_json TEXT NOT NULL DEFAULT '[]',
  past_form TEXT NOT NULL DEFAULT '',
  activities_json TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cursor_index INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL,
  activities_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS sessions_one_active ON sessions(lesson_id, student_id) WHERE status = 'active';

CREATE TABLE IF NOT EXISTS attempts (
  id TEXT PRIMARY KEY,
  session_id TEXT REFERENCES sessions(id) ON DELETE CASCADE,
  lesson_id TEXT REFERENCES lessons(id) ON DELETE CASCADE,
  lesson_item_id TEXT,
  activity_id TEXT NOT NULL,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sense_id TEXT,
  skill TEXT NOT NULL,
  response_type TEXT NOT NULL,
  prompt_snapshot TEXT NOT NULL,
  answer TEXT NOT NULL DEFAULT '',
  used_hint INTEGER NOT NULL DEFAULT 0,
  saw_solution INTEGER NOT NULL DEFAULT 0,
  outcome TEXT NOT NULL,
  error_type TEXT NOT NULL DEFAULT '',
  word_use TEXT NOT NULL DEFAULT '',
  feedback TEXT NOT NULL DEFAULT '',
  revealed INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'study',
  counts_toward_review INTEGER NOT NULL DEFAULT 1,
  schedule_applied INTEGER NOT NULL DEFAULT 0,
  excluded INTEGER NOT NULL DEFAULT 0,
  idempotency_key TEXT,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS attempts_idem ON attempts(student_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS attempts_sense ON attempts(student_id, sense_id, created_at);

CREATE TABLE IF NOT EXISTS review_state (
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sense_id TEXT NOT NULL REFERENCES senses(id) ON DELETE CASCADE,
  skill TEXT NOT NULL,
  step INTEGER NOT NULL DEFAULT 0,
  due_on TEXT NOT NULL,
  last_promoted_on TEXT,
  last_contact_on TEXT,
  independent_attempts INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (student_id, sense_id, skill)
);

CREATE INDEX IF NOT EXISTS review_due ON review_state(student_id, due_on);

CREATE TABLE IF NOT EXISTS threads (
  id TEXT PRIMARY KEY,
  classroom_id TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  lesson_id TEXT,
  sense_id TEXT,
  attempt_id TEXT,
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT 'free',
  context_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS threads_open ON threads(classroom_id, status);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  kind TEXT NOT NULL,
  idempotency_key TEXT,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS messages_idem ON messages(sender_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  classroom_id TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  href TEXT NOT NULL DEFAULT '',
  thread_id TEXT,
  lesson_id TEXT,
  read_at TEXT,
  dedupe_key TEXT,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS notifications_dedupe ON notifications(user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS notifications_inbox ON notifications(user_id, read_at, created_at);

CREATE TABLE IF NOT EXISTS marks (
  student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sense_id TEXT NOT NULL REFERENCES senses(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (student_id, sense_id)
);

CREATE TABLE IF NOT EXISTS images (
  id TEXT PRIMARY KEY,
  classroom_id TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  created_at TEXT NOT NULL
);
