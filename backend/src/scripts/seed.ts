import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type Database from "better-sqlite3";
import {
  type AttendanceRecordEntity,
  type ClassSessionEntity,
  type EducatorEntity,
  type EnrollmentEntity,
  type EvaluationEntity,
  type EvaluationLevelEntity,
  type GroupEntity,
  type IndicatorEntity,
  type ProgramEntity,
  type StudentEntity,
  type UserEntity
} from "../database/entities.js";
import { createDatabase } from "../database/connection-pool-config.js";
import { Argon2PasswordHasher } from "../auth/password-hasher.js";
import {
  AttendanceRecordRepository,
  ClassSessionRepository,
  EducatorRepository,
  EnrollmentRepository,
  EvaluationLevelRepository,
  EvaluationRepository,
  GroupRepository,
  IndicatorRepository,
  ProgramRepository,
  StudentRepository,
  UserRepository
} from "../repositories/entities-repositories.js";

const createdAt = "2026-08-15T12:00:00.000Z";
const dateRange = { from: "2026-09-01", to: "2026-11-30" };
const demoPasswords = {
  administrative: "LucyAdminDemo2026!",
  educator: "LucyEducatorDemo2026!",
  student: "LucyStudentDemo2026!"
} as const;

const programData = [
  ["Laboratorio de Artes Visuales", "Exploración de técnicas, materiales e ideas visuales."],
  ["Danza", "Movimiento, expresión corporal y creación colectiva."],
  ["Teatro", "Interpretación, juego escénico y trabajo en equipo."],
  ["Cuerdas Pulsadas", "Iniciación e interpretación de instrumentos de cuerda pulsada."],
  ["Cuerdas Sinfónicas", "Práctica instrumental y ensamble de cuerdas."],
  ["Banda Músico Marcial", "Formación musical, ritmo y práctica de conjunto."],
  ["Coros", "Técnica vocal, escucha y repertorio coral."]
] as const;

const educatorNames = [
  "Valentina Marín",
  "Santiago Ríos",
  "Camila Restrepo",
  "Andrés Salazar",
  "Laura Castaño",
  "Mateo Ospina",
  "Juliana Vélez",
  "Nicolás Giraldo"
];

const firstNames = [
  "Sara", "Samuel", "Isabella", "Juan", "Mariana", "Santiago", "Valeria", "Nicolás",
  "Gabriela", "Tomás", "Luciana", "David", "Emilia", "Sebastián", "Manuela", "Simón",
  "Antonella", "Daniel", "Salomé", "Alejandro", "Catalina", "Felipe", "Paula", "Martín"
];
const lastNames = [
  "Gómez", "Rodríguez", "Martínez", "López", "García", "Hernández", "Ramírez", "Torres",
  "Vargas", "Muñoz", "Castro", "Rojas", "Moreno", "Restrepo", "Cárdenas", "Ospina"
];
const neighborhoods = [
  "Cuba", "Centro", "Álamos", "Villa Santana", "El Poblado", "La Pradera",
  "San Joaquín", "Dosquebradas"
];
const cities = ["Pereira", "Pereira", "Pereira", "Dosquebradas", "Santa Rosa de Cabal", "La Virginia"];
const schedules = [
  ["MONDAY", "WEDNESDAY"],
  ["TUESDAY", "THURSDAY"],
  ["WEDNESDAY", "FRIDAY"],
  ["TUESDAY", "SATURDAY"],
  ["MONDAY", "THURSDAY"]
] as const;
const weekdayNames = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
const evaluationComments = [
  "Participa con curiosidad y explora distintas soluciones.",
  "Fortalece su técnica y aprovecha las observaciones del grupo.",
  "Comparte ideas y demuestra constancia durante la práctica."
];

export interface SeedSummary {
  programs: number;
  groups: number;
  educators: number;
  students: number;
  sessions: number;
  attendanceRecords: number;
  evaluations: number;
}

function createEducators(): EducatorEntity[] {
  return educatorNames.map((fullName, index) => {
    const number = String(index + 1).padStart(2, "0");
    return {
      id: `educator-${number}`,
      userId: `user-educator-${number}`,
      fullName,
      documentId: `DEMO-ED-${number}`,
      phone: `+57 300 555 1${number}00`,
      email: `educador.${number}@example.test`
    };
  });
}

interface DemoPasswordHashes {
  administrative: string;
  educator: string;
  student: string;
}

function createUsers(educators: EducatorEntity[], passwordHashes: DemoPasswordHashes): UserEntity[] {
  const users: UserEntity[] = [
    {
      id: "user-admin-demo",
      email: "administrativo@example.test",
      username: "admin.demo",
      passwordHash: passwordHashes.administrative,
      role: "ADMINISTRATIVO",
      mustChangePassword: true,
      failedAttempts: 0,
      locked: false,
      createdAt
    }
  ];

  educators.forEach((educator, index) => {
    const number = String(index + 1).padStart(2, "0");
    users.push({
      id: educator.userId,
      email: educator.email,
      username: `educador.demo.${number}`,
      passwordHash: index === 0 ? passwordHashes.educator : null,
      role: "EDUCADOR",
      mustChangePassword: true,
      failedAttempts: 0,
      locked: false,
      createdAt
    });
  });
  return users;
}

function createPrograms(): ProgramEntity[] {
  return programData.map(([name, description], index) => ({
    id: `program-${String(index + 1).padStart(2, "0")}`,
    name,
    description,
    active: true
  }));
}

function createGroups(programs: ProgramEntity[], educators: EducatorEntity[]): GroupEntity[] {
  return Array.from({ length: 15 }, (_value, index) => {
    const number = index + 1;
    const scheduleDays: string[] = [...schedules[index % schedules.length]];
    const isSaturdayGroup = scheduleDays.includes("SATURDAY");
    return {
      id: `group-${String(number).padStart(2, "0")}`,
      programId: programs[index % programs.length].id,
      educatorId: educators[index % educators.length].id,
      name: `Grupo ${String(number).padStart(2, "0")}`,
      classroom: `Salón ${201 + (index % 8)}`,
      scheduleDays,
      scheduleStart: isSaturdayGroup ? "09:00" : "16:00",
      scheduleEnd: isSaturdayGroup ? "11:00" : "18:00",
      capacity: 10,
      version: 1,
      active: true
    };
  });
}

function createStudents(): StudentEntity[] {
  return Array.from({ length: 120 }, (_value, index) => {
    const number = index + 1;
    const age = 9 + ((index * 7) % 20);
    const birthMonth = String((index * 5) % 12 + 1).padStart(2, "0");
    const birthDay = String((index * 11) % 27 + 1).padStart(2, "0");
    const firstName = firstNames[index % firstNames.length];
    const lastName = lastNames[Math.floor(index / firstNames.length) % lastNames.length];
    const secondLastName = lastNames[(index * 3 + 5) % lastNames.length];
    const fullName = `${firstName} ${lastName} ${secondLastName}`;
    const email = `estudiante.${String(number).padStart(3, "0")}@example.test`;
    const gender = index % 10 < 5 ? "Femenino" : index % 10 < 9 ? "Masculino" : "No informa";

    return {
      id: `student-${String(number).padStart(3, "0")}`,
      userId: `user-student-${String(number).padStart(3, "0")}`,
      documentId: `DEMO-CC-${String(number).padStart(5, "0")}`,
      fullName,
      birthDate: `${2026 - age}-${birthMonth}-${birthDay}`,
      phone: `+57 300 555 ${String(number).padStart(4, "0")}`,
      email,
      address: `Carrera ${10 + (index % 80)} # ${5 + (index % 40)}-${10 + (index % 70)}`,
      neighborhood: neighborhoods[index % neighborhoods.length],
      cityOfOrigin: cities[index % cities.length],
      gender,
      guardianName: age < 18 ? `${firstNames[(index + 7) % firstNames.length]} ${lastName}` : null,
      privacyConsentAt: "2026-08-15T12:00:00.000Z"
    };
  });
}

function createStudentUsers(
  students: StudentEntity[],
  passwordHashes: DemoPasswordHashes
): UserEntity[] {
  return students.map((student, index) => ({
    id: student.userId,
    email: student.email,
    username: `estudiante.demo.${String(index + 1).padStart(3, "0")}`,
    passwordHash: index === 0 ? passwordHashes.student : null,
    role: "ESTUDIANTE",
    mustChangePassword: true,
    failedAttempts: 0,
    locked: false,
    createdAt
  }));
}

function createEvaluationCatalog(programs: ProgramEntity[]): {
  indicators: IndicatorEntity[];
  levels: EvaluationLevelEntity[];
} {
  const indicators = programs.flatMap((program) => [
    {
      id: `indicator-${program.id}-01`,
      programId: program.id,
      name: "Exploración y creatividad",
      description: "Explora ideas, materiales y posibilidades expresivas."
    },
    {
      id: `indicator-${program.id}-02`,
      programId: program.id,
      name: "Participación y práctica",
      description: "Participa en las actividades y desarrolla su práctica artística."
    }
  ]);
  const levels = [
    { id: "level-1", name: "En proceso", order: 1 },
    { id: "level-2", name: "Satisfactorio", order: 2 },
    { id: "level-3", name: "Destacado", order: 3 }
  ];
  return { indicators, levels };
}

function makeSessionDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function getGroupSessions(group: GroupEntity): ClassSessionEntity[] {
  const targetWeekdays = new Set(group.scheduleDays);
  const sessions: ClassSessionEntity[] = [];
  const current = new Date(`${dateRange.from}T00:00:00.000Z`);
  const finalDate = new Date(`${dateRange.to}T00:00:00.000Z`);

  while (current <= finalDate) {
    const date = makeSessionDate(current);
    if (targetWeekdays.has(weekdayNames[current.getUTCDay()])) {
      sessions.push({ id: `session-${group.id}-${date.replace(/-/g, "")}`, groupId: group.id, date });
    }
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return sessions;
}

function attendanceStatus(studentNumber: number, sessionNumber: number): AttendanceRecordEntity["status"] {
  if (studentNumber <= 6) {
    const pattern = (studentNumber + sessionNumber) % 5;
    return pattern <= 2 ? "AUSENTE" : pattern === 3 ? "EXCUSADO" : "PRESENTE";
  }

  const pattern = (studentNumber * 3 + sessionNumber) % 20;
  return pattern < 2 ? "AUSENTE" : pattern === 2 ? "EXCUSADO" : "PRESENTE";
}

function seedWithinTransaction(
  database: Database.Database,
  passwordHashes: DemoPasswordHashes
): SeedSummary {
  const userRepository = new UserRepository(database);
  const educatorRepository = new EducatorRepository(database);
  const studentRepository = new StudentRepository(database);
  const programRepository = new ProgramRepository(database);
  const groupRepository = new GroupRepository(database);
  const enrollmentRepository = new EnrollmentRepository(database);
  const classSessionRepository = new ClassSessionRepository(database);
  const attendanceRepository = new AttendanceRecordRepository(database);
  const indicatorRepository = new IndicatorRepository(database);
  const evaluationLevelRepository = new EvaluationLevelRepository(database);
  const evaluationRepository = new EvaluationRepository(database);

  const educators = createEducators();
  const students = createStudents();
  const programs = createPrograms();
  const groups = createGroups(programs, educators);
  const { indicators, levels } = createEvaluationCatalog(programs);
  const users = [
    ...createUsers(educators, passwordHashes),
    ...createStudentUsers(students, passwordHashes)
  ];

  users.forEach((user) => userRepository.save(user));
  educators.forEach((educator) => educatorRepository.save(educator));
  programs.forEach((program) => programRepository.save(program));
  groups.forEach((group) => groupRepository.save(group));
  students.forEach((student) => studentRepository.save(student));
  indicators.forEach((indicator) => indicatorRepository.save(indicator));
  levels.forEach((level) => evaluationLevelRepository.save(level));

  let sessionCount = 0;
  let attendanceCount = 0;
  let evaluationCount = 0;
  const enrollmentIdsByGroup = new Map<string, EnrollmentEntity[]>();

  students.forEach((student, index) => {
    const groupIndex = index < 18 ? Math.floor(index / 9) : 2 + Math.floor((index - 18) / 8);
    const group = groups[groupIndex];
    const enrollment: EnrollmentEntity = {
      id: `enrollment-${String(index + 1).padStart(3, "0")}`,
      studentId: student.id,
      groupId: group.id,
      status: "ACTIVA",
      enrolledAt: "2026-08-20T12:00:00.000Z"
    };
    enrollmentRepository.save(enrollment);
    const groupEnrollments = enrollmentIdsByGroup.get(group.id) ?? [];
    groupEnrollments.push(enrollment);
    enrollmentIdsByGroup.set(group.id, groupEnrollments);
  });

  groups.forEach((group) => {
    const enrollments = enrollmentIdsByGroup.get(group.id) ?? [];
    const sessions = getGroupSessions(group);
    sessions.forEach((session, sessionIndex) => {
      classSessionRepository.save(session);
      sessionCount += 1;
      enrollments.forEach((enrollment) => {
        const attendance: AttendanceRecordEntity = {
          id: `attendance-${session.id}-${enrollment.id}`,
          sessionId: session.id,
          enrollmentId: enrollment.id,
          status: attendanceStatus(Number(enrollment.studentId.slice(-3)), sessionIndex),
          updatedAt: `${session.date}T18:00:00.000Z`
        };
        attendanceRepository.save(attendance);
        attendanceCount += 1;
      });
    });
  });

  students.forEach((student, index) => {
    const groupIndex = index < 18 ? Math.floor(index / 9) : 2 + Math.floor((index - 18) / 8);
    const group = groups[groupIndex];
    const enrollmentId = `enrollment-${String(index + 1).padStart(3, "0")}`;
    const groupIndicators = indicators.filter((indicator) => indicator.programId === group.programId);
    groupIndicators.forEach((indicator, indicatorIndex) => {
      const evaluation: EvaluationEntity = {
        id: `evaluation-${enrollmentId}-${indicator.id}`,
        enrollmentId,
        indicatorId: indicator.id,
        levelId: `level-${((index + indicatorIndex) % levels.length) + 1}`,
        comment: evaluationComments[(index + indicatorIndex) % evaluationComments.length],
        educatorId: group.educatorId,
        createdAt: "2026-11-27T18:00:00.000Z"
      };
      evaluationRepository.save(evaluation);
      evaluationCount += 1;
    });
  });

  return {
    programs: programs.length,
    groups: groups.length,
    educators: educators.length,
    students: students.length,
    sessions: sessionCount,
    attendanceRecords: attendanceCount,
    evaluations: evaluationCount
  };
}

export async function seedDemoData(database: Database.Database): Promise<SeedSummary> {
  const hasher = new Argon2PasswordHasher();
  const [administrative, educator, student] = await Promise.all([
    hasher.hash(demoPasswords.administrative),
    hasher.hash(demoPasswords.educator),
    hasher.hash(demoPasswords.student)
  ]);
  const passwordHashes = { administrative, educator, student };
  return database.transaction(() => seedWithinTransaction(database, passwordHashes))();
}

async function runSeed(): Promise<void> {
  const database = createDatabase();
  try {
    const summary = await seedDemoData(database);
    console.log("Datos de demostración listos:", JSON.stringify(summary));
  } finally {
    database.close();
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  void runSeed().catch((error: unknown) => {
    console.error(
      "No fue posible cargar los datos de demostración.",
      error instanceof Error ? error.message : "Error desconocido."
    );
    process.exitCode = 1;
  });
}
