export const schema = `
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT,
    role TEXT NOT NULL CHECK (role IN ('ESTUDIANTE', 'EDUCADOR', 'ADMINISTRATIVO')),
    must_change_password INTEGER NOT NULL DEFAULT 0 CHECK (must_change_password IN (0, 1)),
    failed_attempts INTEGER NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
    locked INTEGER NOT NULL DEFAULT 0 CHECK (locked IN (0, 1)),
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS students (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    document_id TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    birth_date TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL,
    address TEXT NOT NULL,
    neighborhood TEXT NOT NULL,
    city_of_origin TEXT NOT NULL,
    gender TEXT NOT NULL,
    guardian_name TEXT,
    privacy_consent_at TEXT
  );

  CREATE TABLE IF NOT EXISTS educators (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    document_id TEXT NOT NULL UNIQUE,
    phone TEXT NOT NULL,
    email TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS programs (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
  );

  CREATE TABLE IF NOT EXISTS groups (
    id TEXT PRIMARY KEY,
    program_id TEXT NOT NULL REFERENCES programs(id),
    educator_id TEXT NOT NULL REFERENCES educators(id),
    name TEXT NOT NULL,
    classroom TEXT NOT NULL,
    schedule_days TEXT NOT NULL,
    schedule_start TEXT NOT NULL,
    schedule_end TEXT NOT NULL,
    capacity INTEGER NOT NULL CHECK (capacity > 0),
    version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    UNIQUE (program_id, name)
  );

  CREATE TABLE IF NOT EXISTS enrollments (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL REFERENCES students(id),
    group_id TEXT NOT NULL REFERENCES groups(id),
    status TEXT NOT NULL CHECK (status IN ('ACTIVA', 'RETIRADA')),
    enrolled_at TEXT NOT NULL,
    withdrawn_at TEXT,
    UNIQUE (student_id, group_id)
  );

  CREATE TABLE IF NOT EXISTS enrollment_periods (
    id TEXT PRIMARY KEY,
    enrollment_id TEXT NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
    enrolled_at TEXT NOT NULL,
    withdrawn_at TEXT,
    CHECK (withdrawn_at IS NULL OR withdrawn_at >= enrolled_at),
    UNIQUE (enrollment_id, enrolled_at)
  );

  CREATE TABLE IF NOT EXISTS class_sessions (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL REFERENCES groups(id),
    date TEXT NOT NULL,
    UNIQUE (group_id, date)
  );

  CREATE TABLE IF NOT EXISTS attendance_records (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES class_sessions(id) ON DELETE CASCADE,
    enrollment_id TEXT NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('PRESENTE', 'AUSENTE', 'EXCUSADO')),
    updated_at TEXT NOT NULL,
    UNIQUE (session_id, enrollment_id)
  );

  CREATE TABLE IF NOT EXISTS indicators (
    id TEXT PRIMARY KEY,
    program_id TEXT REFERENCES programs(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    UNIQUE (program_id, name)
  );

  CREATE TABLE IF NOT EXISTS evaluation_levels (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    "order" INTEGER NOT NULL UNIQUE
  );

  CREATE TABLE IF NOT EXISTS evaluations (
    id TEXT PRIMARY KEY,
    enrollment_id TEXT NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
    indicator_id TEXT NOT NULL REFERENCES indicators(id),
    level_id TEXT NOT NULL REFERENCES evaluation_levels(id),
    comment TEXT NOT NULL,
    educator_id TEXT NOT NULL REFERENCES educators(id),
    created_at TEXT NOT NULL,
    UNIQUE (enrollment_id, indicator_id)
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    event_type TEXT NOT NULL,
    entity TEXT NOT NULL,
    entity_id TEXT,
    ip TEXT,
    timestamp TEXT NOT NULL,
    details TEXT
  );

  CREATE TABLE IF NOT EXISTS outbox_emails (
    id TEXT PRIMARY KEY,
    "to" TEXT NOT NULL,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('PENDING', 'SENT', 'FAILED')),
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_groups_program_id ON groups(program_id);
  CREATE INDEX IF NOT EXISTS idx_groups_educator_id ON groups(educator_id);
  CREATE INDEX IF NOT EXISTS idx_enrollments_group_status ON enrollments(group_id, status);
  CREATE INDEX IF NOT EXISTS idx_enrollments_student_status ON enrollments(student_id, status);
  CREATE INDEX IF NOT EXISTS idx_enrollment_periods_dates ON enrollment_periods(enrolled_at, withdrawn_at);
  CREATE INDEX IF NOT EXISTS idx_class_sessions_group_date ON class_sessions(group_id, date);
  CREATE INDEX IF NOT EXISTS idx_attendance_records_session ON attendance_records(session_id);
  CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp);
  CREATE INDEX IF NOT EXISTS idx_evaluations_enrollment ON evaluations(enrollment_id);
`;
