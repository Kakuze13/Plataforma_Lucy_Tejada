import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ConnectionPoolConfig, createDatabase } from "./connection-pool-config.js";
import { seedDemoData } from "../scripts/seed.js";
import { ClassSessionRepository, StudentRepository } from "../repositories/entities-repositories.js";
import type Database from "better-sqlite3";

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
          "WHERE e.status = 'ACTIVA' GROUP BY e.student_id " +
          "HAVING SUM(CASE WHEN a.status = 'PRESENTE' THEN 1 ELSE 0 END) * 1.0 / COUNT(*) < 0.5)"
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
});
