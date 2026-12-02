import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ExcelJS from "exceljs";
import request from "supertest";
import { performance } from "node:perf_hooks";
import type Database from "better-sqlite3";
import { createApp } from "../app.js";
import { AuditEventQueue } from "../audit/audit-event-queue.js";
import { AuditQueryService } from "../audit/audit-query-service.js";
import { AuditService } from "../audit/audit-service.js";
import { AuthService } from "../auth/auth-service.js";
import { JwtTokenProvider } from "../auth/jwt-token-provider.js";
import { ConnectionPoolConfig, createDatabase } from "../database/connection-pool-config.js";
import type {
  EducatorEntity,
  GroupEntity,
  StudentEntity,
  UserEntity
} from "../database/entities.js";
import {
  AuditLogRepository,
  EducatorRepository,
  EnrollmentRepository,
  GroupRepository,
  ProgramRepository,
  StudentRepository,
  UserRepository
} from "../repositories/entities-repositories.js";
import {
  CsvExporter,
  ExcelExporter,
  PdfExporter,
  type ReportExporter,
  type ReportFormat
} from "./report-exporters.js";
import { ReportRepository } from "./report-repository.js";
import { ReportService } from "./report-service.js";

describe("administrative reports", () => {
  let database: Database.Database;
  let reportRepository: ReportRepository;
  let reportService: ReportService;
  let users: UserRepository;
  let tokenProvider: JwtTokenProvider;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    database = createDatabase(new ConnectionPoolConfig(":memory:", 5_000));
    users = new UserRepository(database);
    const students = new StudentRepository(database);
    const enrollments = new EnrollmentRepository(database);
    const programs = new ProgramRepository(database);
    const educators = new EducatorRepository(database);
    const groups = new GroupRepository(database);
    users.save(makeUser("admin-user", "admin@example.test", "admin.demo", "ADMINISTRATIVO"));
    users.save(makeUser("educator-user", "educator@example.test", "educator.demo", "EDUCADOR"));
    educators.save(makeEducator());
    programs.save({
      id: "program-one",
      name: "Danza",
      description: "Formación artística",
      active: true
    });
    groups.save(makeGroup());

    for (let index = 1; index <= 25; index += 1) {
      const suffix = String(index).padStart(2, "0");
      const userId = `student-user-${suffix}`;
      const studentId = `student-${suffix}`;
      users.save(
        makeUser(
          userId,
          `student.${suffix}@example.test`,
          `student.${suffix}`,
          "ESTUDIANTE"
        )
      );
      students.save(makeStudent(studentId, userId, index));
      enrollments.save({
        id: `enrollment-${suffix}`,
        studentId,
        groupId: "group-one",
        status: index === 25 ? "RETIRADA" : "ACTIVA",
        enrolledAt: `2026-10-${String((index % 28) + 1).padStart(2, "0")}T10:00:00.000Z`
      });
    }

    reportRepository = new ReportRepository(database);
    reportService = new ReportService(
      reportRepository,
      [new CsvExporter(), new ExcelExporter(), new PdfExporter()]
    );
    tokenProvider = new JwtTokenProvider("report-test-secret-at-least-32-characters");
    const authService = new AuthService(
      users,
      { hash: async (value) => value, verify: async () => true },
      tokenProvider,
      5
    );
    app = createApp(
      database,
      authService,
      tokenProvider,
      new AuditService(new AuditEventQueue(), { schedule: () => undefined }),
      new AuditQueryService(new AuditLogRepository(database)),
      undefined,
      { NODE_ENV: "test" },
      undefined,
      undefined,
      { reportService }
    );
  });

  afterEach(() => {
    database.close();
  });

  it("applies filters, returns fixed-size pages, and exports the same complete filtered set", async () => {
    const token = tokenProvider.issue({
      id: "admin-user",
      role: "ADMINISTRATIVO",
      mustChangePassword: false
    });
    const startedAt = performance.now();
    const firstPage = await request(app)
      .get("/api/reports/preview?page=1&neighborhood=Centro&gender=Femenino")
      .set("Authorization", `Bearer ${token}`);
    expect(firstPage.status).toBe(200);
    expect(firstPage.body.pageSize).toBe(20);
    expect(firstPage.body.total).toBe(12);
    expect(firstPage.body.items).toHaveLength(12);
    expect(firstPage.body.items.every((item: { neighborhood: string; gender: string }) =>
      item.neighborhood === "Centro" && item.gender === "Femenino"
    )).toBe(true);
    expect(performance.now() - startedAt).toBeLessThan(4_000);
    const expectedEmails = firstPage.body.items.map((item: { email: string }) => item.email);

    const pageTwo = await request(app)
      .get("/api/reports/preview?page=2")
      .set("Authorization", `Bearer ${token}`);
    expect(pageTwo.body.total).toBe(25);
    expect(pageTwo.body.items).toHaveLength(5);

    const query = "neighborhood=Centro&gender=Femenino";
    const csv = await request(app)
      .get(`/api/reports/export/csv?${query}`)
      .set("Authorization", `Bearer ${token}`)
      .buffer(true)
      .parse(binaryParser);
    expect(csv.status).toBe(200);
    expect(csv.headers["content-type"]).toContain("text/csv");
    const csvText = (csv.body as Buffer).toString("utf8");
    expect(csvText.split("\r\n").filter(Boolean)).toHaveLength(13);
    expect(expectedEmails.every((email: string) => csvText.includes(email))).toBe(true);

    const xlsx = await request(app)
      .get(`/api/reports/export/xlsx?${query}`)
      .set("Authorization", `Bearer ${token}`)
      .buffer(true)
      .parse(binaryParser);
    expect(xlsx.status).toBe(200);
    expect(xlsx.headers["content-type"]).toContain("spreadsheetml");
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(xlsx.body as Buffer);
    const worksheet = workbook.getWorksheet("Estudiantes");
    expect(worksheet?.rowCount).toBe(13);
    const xlsxEmails = worksheet === undefined
      ? []
      : Array.from({ length: worksheet.rowCount - 1 }, (_, index) =>
        String(worksheet.getRow(index + 2).getCell(3).value)
      );
    expect(xlsxEmails).toEqual(expectedEmails);

    const pdf = await request(app)
      .get(`/api/reports/export/pdf?${query}`)
      .set("Authorization", `Bearer ${token}`)
      .buffer(true)
      .parse(binaryParser);
    expect(pdf.status).toBe(200);
    expect(pdf.headers["content-type"]).toContain("application/pdf");
    const pdfBuffer = pdf.body as Buffer;
    expect(pdfBuffer.subarray(0, 4).toString("ascii")).toBe("%PDF");
    const pdfText = [...pdfBuffer.toString("latin1").matchAll(/<([0-9a-f]+)>/gi)]
      .map((match) => Buffer.from(match[1], "hex").toString("latin1"))
      .join("");
    expect(expectedEmails.every((email: string) => pdfText.includes(email))).toBe(true);
  });

  it("authorizes administrators only and requires a bounded export size", async () => {
    const educatorToken = tokenProvider.issue({
      id: "educator-user",
      role: "EDUCADOR",
      mustChangePassword: false
    });
    const forbidden = await request(app)
      .get("/api/reports/preview")
      .set("Authorization", `Bearer ${educatorToken}`);
    expect(forbidden.status).toBe(403);

    const adminToken = tokenProvider.issue({
      id: "admin-user",
      role: "ADMINISTRATIVO",
      mustChangePassword: false
    });
    const badPage = await request(app)
      .get("/api/reports/preview?page=0")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(badPage.status).toBe(400);

    const tinyExport = new ReportService(
      reportRepository,
      [new CsvExporter()],
      1
    );
    await expect(tinyExport.export({}, "csv")).rejects.toMatchObject({
      statusCode: 413
    });
    expect(() => new ReportService(reportRepository, [new CsvExporter(), new CsvExporter()]))
      .toThrow(/más de un exportador/i);
  });

  it("provides report filter options and follows the strategy for additional formats", async () => {
    const token = tokenProvider.issue({
      id: "admin-user",
      role: "ADMINISTRATIVO",
      mustChangePassword: false
    });
    const catalog = await request(app)
      .get("/api/reports/catalog?programId=program-one")
      .set("Authorization", `Bearer ${token}`);
    expect(catalog.status).toBe(200);
    expect(catalog.body.programs).toEqual([{ id: "program-one", name: "Danza" }]);
    expect(catalog.body.groups).toEqual([
      { id: "group-one", name: "Grupo piloto", programId: "program-one", programName: "Danza" }
    ]);
    expect(catalog.body.neighborhoods).toContain("Centro");
    expect(catalog.body.genders).toEqual(["Femenino", "Masculino"]);

    const exporter = {
      format: "csv" as ReportFormat,
      contentType: "text/plain",
      fileExtension: "txt",
      export: vi.fn(async () => Buffer.from("extra-format"))
    } satisfies ReportExporter;
    const strategyService = new ReportService(reportRepository, [exporter]);
    const exported = await strategyService.export({ programId: "program-one" }, "csv");
    expect(exporter.export).toHaveBeenCalledOnce();
    expect(exported.buffer.toString()).toBe("extra-format");
    expect(exported.contentType).toBe("text/plain");
  });
});

function binaryParser(response: NodeJS.ReadableStream, callback: (error: Error | null, body?: Buffer) => void) {
  const chunks: Buffer[] = [];
  response.on("data", (chunk: Buffer) => chunks.push(chunk));
  response.on("end", () => callback(null, Buffer.concat(chunks)));
  response.on("error", (error: Error) => callback(error));
}

function makeUser(
  id: string,
  email: string,
  username: string,
  role: UserEntity["role"]
): UserEntity {
  return {
    id,
    email,
    username,
    passwordHash: "test-hash",
    role,
    mustChangePassword: false,
    failedAttempts: 0,
    locked: false,
    createdAt: "2026-10-01T00:00:00.000Z"
  };
}

function makeEducator(): EducatorEntity {
  return {
    id: "educator-one",
    userId: "educator-user",
    fullName: "Educadora de prueba",
    documentId: "EDU-1",
    phone: "3005551234",
    email: "educator@example.test"
  };
}

function makeGroup(): GroupEntity {
  return {
    id: "group-one",
    programId: "program-one",
    educatorId: "educator-one",
    name: "Grupo piloto",
    classroom: "Aula 1",
    scheduleDays: ["MONDAY"],
    scheduleStart: "16:00",
    scheduleEnd: "18:00",
    capacity: 30,
    version: 1,
    active: true
  };
}

function makeStudent(id: string, userId: string, index: number): StudentEntity {
  return {
    id,
    userId,
    documentId: `DOC-${String(index).padStart(3, "0")}`,
    fullName: `Estudiante ${String(index).padStart(2, "0")}`,
    birthDate: "2008-05-04",
    phone: `300555${String(index).padStart(4, "0")}`,
    email: `student.${String(index).padStart(2, "0")}@example.test`,
    address: "Calle de prueba",
    neighborhood: index % 2 === 0 ? "Centro" : "Cuba",
    cityOfOrigin: index % 3 === 0 ? "Pereira" : "Dosquebradas",
    gender: index % 2 === 0 ? "Femenino" : "Masculino",
    guardianName: "Acudiente",
    privacyConsentAt: "2026-10-01T00:00:00.000Z"
  };
}
