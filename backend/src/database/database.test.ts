import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ConnectionPoolConfig, createDatabase } from "./connection-pool-config.js";
import { seedDemoData } from "../scripts/seed.js";
import { ClassSessionRepository, StudentRepository } from "../repositories/entities-repositories.js";
import Database from "better-sqlite3";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { schema } from "./schema.js";

describe("SQLite database and demo seed", () => {
  let database: Database.Database;

  beforeEach(() => {
    database = createDatabase(new ConnectionPoolConfig(":memory:", 5_000));
  });

  afterEach(() => {
    database.close();
  });

  it("creates every relational table and keeps foreign-key checks enabled", () => {
    const tables = database
      .prepare<[], { name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all()
      .map(({ name }) => name);

    expect(tables).toEqual(
      expect.arrayContaining([
        "users",
        "students",
        "educators",
        "programs",
        "groups",
        "enrollments",
        "enrollment_periods",
        "class_sessions",
        "attendance_records",
        "indicators",
        "evaluation_levels",
        "evaluations",
        "audit_logs",
        "outbox_emails"
      ])
    );
    expect(database.pragma("foreign_keys", { simple: true })).toBe(1);
  });

  it("can seed repeatedly without duplicating records and indexes group/date lookups", async () => {
    const firstSeed = await seedDemoData(database);
    const secondSeed = await seedDemoData(database);

    expect(secondSeed).toEqual(firstSeed);
    expect(firstSeed).toMatchObject({
      programs: 7,
      groups: 15,
      educators: 8,
      students: 120
    });
    expect(firstSeed.sessions).toBeGreaterThan(300);
    expect(firstSeed.attendanceRecords).toBeGreaterThan(2_000);
    expect(firstSeed.evaluations).toBe(240);
    expect(
      database.prepare("PRAGMA foreign_key_check").all()
    ).toEqual([]);

    const storedCounts = database
      .prepare<
        [],
        {
          programs: number;
          groups: number;
          educators: number;
          students: number;
          sessions: number;
          attendanceRecords: number;
          evaluations: number;
        }
      >(
        "SELECT " +
          "(SELECT COUNT(*) FROM programs) AS programs, " +
          "(SELECT COUNT(*) FROM groups) AS groups, " +
          "(SELECT COUNT(*) FROM educators) AS educators, " +
          "(SELECT COUNT(*) FROM students) AS students, " +
          "(SELECT COUNT(*) FROM class_sessions) AS sessions, " +
          "(SELECT COUNT(*) FROM attendance_records) AS attendanceRecords, " +
          "(SELECT COUNT(*) FROM evaluations) AS evaluations"
      )
      .get();
    expect(storedCounts).toEqual({
      programs: 7,
      groups: 15,
      educators: 8,
      students: 120,
      sessions: 390,
      attendanceRecords: 3_120,
      evaluations: 240
    });

    const nearlyFullGroups = database
      .prepare<[], { count: number }>(
        "SELECT COUNT(*) AS count FROM (" +
          "SELECT g.id FROM groups g JOIN enrollments e ON e.group_id = g.id " +
          "WHERE e.status = 'ACTIVA' GROUP BY g.id " +
          "HAVING COUNT(e.id) >= 9 AND COUNT(e.id) < MAX(g.capacity))"
      )
      .get();
    expect(nearlyFullGroups?.count).toBe(2);

    const atRiskStudents = database
      .prepare<[], { count: number }>(
        "SELECT COUNT(*) AS count FROM (" +
          "SELECT e.student_id FROM enrollments e " +
          "JOIN attendance_records a ON a.enrollment_id = e.id " +
          "WHERE e.status = 'ACTIVA' AND a.status IN ('PRESENTE', 'AUSENTE') " +
          "GROUP BY e.student_id " +
          "HAVING SUM(CASE WHEN a.status = 'PRESENTE' THEN 1 ELSE 0 END) * 1.0 / " +
          "NULLIF(SUM(CASE WHEN a.status IN ('PRESENTE', 'AUSENTE') THEN 1 ELSE 0 END), 0) < 0.5)"
      )
      .get();
    expect(atRiskStudents?.count).toBe(6);

    const plan = database
      .prepare<[string, string, string], { detail: string }>(
        "EXPLAIN QUERY PLAN SELECT * FROM class_sessions " +
          "WHERE group_id = ? AND date >= ? AND date <= ? ORDER BY date"
      )
      .all("group-01", "2026-09-01", "2026-11-30");
    expect(plan.some(({ detail }) => detail.includes("idx_class_sessions_group_date"))).toBe(true);
  });

  it("maps repository entities and enforces bounded pagination", async () => {
    await seedDemoData(database);
    const students = new StudentRepository(database);
    const student = students.findByDocumentId("DEMO-CC-00001");

    expect(student?.fullName).toBeTruthy();
    expect(student?.guardianName).toBeTruthy();
    expect(students.findAll(2, 0)).toHaveLength(2);
    expect(() => students.findAll(101, 0)).toThrow(RangeError);

    const sessions = new ClassSessionRepository(database);
    expect(sessions.findByGroupAndDateRange("group-01", "2026-09-01", "2026-11-30").length)
      .toBeGreaterThan(20);
    expect(() => sessions.findByGroupAndDateRange("group-01", "2026-11-30", "2026-09-01"))
      .toThrow(RangeError);
  });

  it("adds withdrawal tracking and backfills active enrollments from an existing database", () => {
    const directory = mkdtempSync(join(tmpdir(), "lucy-schema-migration-"));
    const databasePath = join(directory, "legacy.sqlite");
    const legacySchema = schema
      .replace(/[ ]{4}withdrawn_at TEXT,\n(?=[ ]{4}UNIQUE \(student_id, group_id\))/, "")
      .replace(/[ ]{2}CREATE TABLE IF NOT EXISTS enrollment_periods \([\s\S]*?\n[ ]{2}\);\n\n/, "")
      .replace(/[ ]{2}CREATE INDEX IF NOT EXISTS idx_enrollment_periods_dates[^\n]*\n/, "");
    const legacyDatabase = new Database(databasePath);
    legacyDatabase.exec(legacySchema);
    legacyDatabase.exec(
      "INSERT INTO users (id, email, username, role, created_at) VALUES " +
        "('student-user-one', 'one@example.test', 'student.one', 'ESTUDIANTE', '2026-01-01'), " +
        "('student-user-two', 'two@example.test', 'student.two', 'ESTUDIANTE', '2026-01-01'), " +
        "('educator-user', 'educator@example.test', 'educator.one', 'EDUCADOR', '2026-01-01'); " +
        "INSERT INTO students (id, user_id, document_id, full_name, birth_date, phone, email, address, " +
        "neighborhood, city_of_origin, gender) VALUES " +
        "('student-one', 'student-user-one', 'DOC-1', 'Student One', '2008-01-01', '3005550001', " +
        "'one@example.test', 'Test address', 'Centro', 'Pereira', 'Femenino'), " +
        "('student-two', 'student-user-two', 'DOC-2', 'Student Two', '2008-01-01', '3005550002', " +
        "'two@example.test', 'Test address', 'Centro', 'Pereira', 'Masculino'); " +
        "INSERT INTO educators (id, user_id, full_name, document_id, phone, email) VALUES " +
        "('educator-one', 'educator-user', 'Educator One', 'EDU-1', '3005550003', 'educator@example.test'); " +
        "INSERT INTO programs (id, name, description) VALUES ('program-one', 'Program One', 'Test'); " +
        "INSERT INTO groups (id, program_id, educator_id, name, classroom, schedule_days, schedule_start, " +
        "schedule_end, capacity) VALUES " +
        "('group-one', 'program-one', 'educator-one', 'Group One', 'Room 1', '[\"MONDAY\"]', '16:00', '18:00', 10), " +
        "('group-two', 'program-one', 'educator-one', 'Group Two', 'Room 2', '[\"TUESDAY\"]', '16:00', '18:00', 10); " +
        "INSERT INTO enrollments (id, student_id, group_id, status, enrolled_at) VALUES " +
        "('active-enrollment', 'student-one', 'group-one', 'ACTIVA', '2026-09-01T10:00:00.000Z'), " +
        "('retired-enrollment', 'student-two', 'group-two', 'RETIRADA', '2026-08-01T10:00:00.000Z');"
    );
    legacyDatabase.close();

    let migratedDatabase: Database.Database | undefined;
    try {
      migratedDatabase = createDatabase(new ConnectionPoolConfig(databasePath, 5_000));
      const columns = migratedDatabase
        .prepare<[], { name: string }>("PRAGMA table_info(enrollments)")
        .all()
        .map(({ name }) => name);
      expect(columns).toContain("withdrawn_at");
      expect(
        migratedDatabase
          .prepare<[], { enrollment_id: string }>(
            "SELECT enrollment_id FROM enrollment_periods ORDER BY enrollment_id"
          )
          .all()
      ).toEqual([{ enrollment_id: "active-enrollment" }]);
    } finally {
      migratedDatabase?.close();
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
