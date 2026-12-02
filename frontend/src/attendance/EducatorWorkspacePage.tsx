import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

type AttendanceStatus = "PRESENTE" | "AUSENTE" | "EXCUSADO";

interface EducatorGroup {
  id: string;
  name: string;
  programName: string;
  classroom: string;
  scheduleDays: string[];
  scheduleStart: string;
  scheduleEnd: string;
}

interface ClassSession {
  id: string;
  groupId: string;
  date: string;
}

interface StudentRow {
  enrollmentId: string;
  studentId: string;
  fullName: string;
  status?: AttendanceStatus;
  attendancePercentage?: number;
}

interface Indicator {
  id: string;
  name: string;
  description: string;
}

interface EvaluationLevel {
  id: string;
  name: string;
  order: number;
}

interface Evaluation {
  id: string;
  enrollmentId: string;
  indicatorId: string;
  levelId: string;
  comment: string;
  studentName: string;
  indicatorName: string;
  levelName: string;
}

interface GroupSummary {
  totalSessions: number;
  present: number;
  absent: number;
  excused: number;
  attendancePercentage: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isGroup(value: unknown): value is EducatorGroup {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.programName === "string" &&
    typeof value.classroom === "string" &&
    Array.isArray(value.scheduleDays) &&
    value.scheduleDays.every((day) => typeof day === "string") &&
    typeof value.scheduleStart === "string" &&
    typeof value.scheduleEnd === "string";
}

function isSession(value: unknown): value is ClassSession {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.groupId === "string" &&
    typeof value.date === "string";
}

function isStudent(value: unknown): value is StudentRow {
  return isRecord(value) &&
    typeof value.enrollmentId === "string" &&
    typeof value.studentId === "string" &&
    typeof value.fullName === "string" &&
    (value.attendancePercentage === undefined || typeof value.attendancePercentage === "number") &&
    (value.status === undefined ||
      value.status === "PRESENTE" ||
      value.status === "AUSENTE" ||
      value.status === "EXCUSADO");
}

function isIndicator(value: unknown): value is Indicator {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.description === "string";
}

function isLevel(value: unknown): value is EvaluationLevel {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.order === "number";
}

function isEvaluation(value: unknown): value is Evaluation {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.enrollmentId === "string" &&
    typeof value.indicatorId === "string" &&
    typeof value.levelId === "string" &&
    typeof value.comment === "string" &&
    typeof value.studentName === "string" &&
    typeof value.indicatorName === "string" &&
    typeof value.levelName === "string";
}

function isSummary(value: unknown): value is GroupSummary {
  return isRecord(value) &&
    typeof value.totalSessions === "number" &&
    typeof value.present === "number" &&
    typeof value.absent === "number" &&
    typeof value.excused === "number" &&
    typeof value.attendancePercentage === "number";
}

function errorMessage(payload: unknown, fallback: string): string {
  return isRecord(payload) && typeof payload.error === "string" ? payload.error : fallback;
}

async function requestApi(
  path: string,
  token: string,
  init?: RequestInit
): Promise<unknown> {
  const response = await fetch(path, {
    ...init,
    headers: {
      ...(init?.body === undefined ? {} : { "Content-Type": "application/json" }),
      Authorization: `Bearer ${token}`,
      ...init?.headers
    }
  });
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("El servidor devolvió una respuesta no válida.");
  }
  if (!response.ok) {
    throw new Error(errorMessage(payload, "No fue posible completar la solicitud."));
  }
  return payload;
}

function todayAsDateInput(): string {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const dayLabels: Record<string, string> = {
  MONDAY: "Lunes",
  TUESDAY: "Martes",
  WEDNESDAY: "Miércoles",
  THURSDAY: "Jueves",
  FRIDAY: "Viernes",
  SATURDAY: "Sábado",
  SUNDAY: "Domingo"
};

const attendanceLabels: Record<AttendanceStatus, string> = {
  PRESENTE: "Presente",
  AUSENTE: "Ausente",
  EXCUSADO: "Excusado"
};

function isAttendanceStatus(value: string): value is AttendanceStatus {
  return value === "PRESENTE" || value === "AUSENTE" || value === "EXCUSADO";
}

async function fetchGroupSummary(groupId: string, token: string): Promise<GroupSummary> {
  const payload = await requestApi(
    `/api/educator/groups/${encodeURIComponent(groupId)}/summary?from=2000-01-01&to=${todayAsDateInput()}`,
    token
  );
  if (!isSummary(payload)) throw new Error("El resumen de asistencia no es válido.");
  return payload;
}

export function EducatorWorkspacePage() {
  const { session } = useAuth();
  const [groups, setGroups] = useState<EducatorGroup[]>([]);
  const [groupId, setGroupId] = useState("");
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [sessions, setSessions] = useState<ClassSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [sessionDate, setSessionDate] = useState(todayAsDateInput);
  const [indicators, setIndicators] = useState<Indicator[]>([]);
  const [levels, setLevels] = useState<EvaluationLevel[]>([]);
  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
  const [summary, setSummary] = useState<GroupSummary | null>(null);
  const [selectedEnrollmentId, setSelectedEnrollmentId] = useState("");
  const [selectedIndicatorId, setSelectedIndicatorId] = useState("");
  const [selectedLevelId, setSelectedLevelId] = useState("");
  const [comment, setComment] = useState("");
  const [activeTab, setActiveTab] = useState<"attendance" | "evaluation">("attendance");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const selectedGroup = useMemo(
    () => groups.find((group) => group.id === groupId),
    [groups, groupId]
  );
  const selectedEvaluation = evaluations.find(
    (evaluation) =>
      evaluation.enrollmentId === selectedEnrollmentId &&
      evaluation.indicatorId === selectedIndicatorId
  );

  useEffect(() => {
    if (session === null) return;
    const accessToken = session.accessToken;
    let active = true;
    async function loadGroups() {
      try {
        const payload = await requestApi("/api/educator/groups", accessToken);
        if (!isRecord(payload) || !Array.isArray(payload.items)) {
          throw new Error("El servidor devolvió grupos con un formato no válido.");
        }
        const groupItems = payload.items.filter(isGroup);
        if (groupItems.length !== payload.items.length) {
          throw new Error("El servidor devolvió grupos con un formato no válido.");
        }
        if (active) {
          setGroups(groupItems);
          setGroupId((current) => current || groupItems[0]?.id || "");
        }
      } catch (requestError) {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : "No fue posible cargar tus grupos.");
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void loadGroups();
    return () => { active = false; };
  }, [session]);

  useEffect(() => {
    if (session === null || groupId === "") return;
    const accessToken = session.accessToken;
    let active = true;
    async function loadGroupWorkspace() {
      setIsLoading(true);
      setError("");
      setNotice("");
      setSelectedSessionId("");
      try {
        const base = `/api/educator/groups/${encodeURIComponent(groupId)}`;
        const [studentPayload, sessionPayload, catalogPayload, evaluationPayload, summaryPayload] =
          await Promise.all([
            requestApi(`${base}/students`, accessToken),
            requestApi(`${base}/sessions`, accessToken),
            requestApi(`${base}/evaluation-catalog`, accessToken),
            requestApi(`${base}/evaluations`, accessToken),
            fetchGroupSummary(groupId, accessToken)
          ]);
        if (!isRecord(studentPayload) || !Array.isArray(studentPayload.items)) {
          throw new Error("El servidor devolvió estudiantes con un formato no válido.");
        }
        const studentItems = studentPayload.items.filter(isStudent);
        if (studentItems.length !== studentPayload.items.length) {
          throw new Error("El servidor devolvió estudiantes con un formato no válido.");
        }
        if (!isRecord(sessionPayload) || !Array.isArray(sessionPayload.items)) {
          throw new Error("El servidor devolvió sesiones con un formato no válido.");
        }
        const sessionItems = sessionPayload.items.filter(isSession);
        if (sessionItems.length !== sessionPayload.items.length) {
          throw new Error("El servidor devolvió sesiones con un formato no válido.");
        }
        if (!isRecord(catalogPayload) || !Array.isArray(catalogPayload.indicators) || !Array.isArray(catalogPayload.levels)) {
          throw new Error("El servidor devolvió un catálogo de evaluación no válido.");
        }
        const indicatorItems = catalogPayload.indicators.filter(isIndicator);
        const levelItems = catalogPayload.levels.filter(isLevel);
        if (
          indicatorItems.length !== catalogPayload.indicators.length ||
          levelItems.length !== catalogPayload.levels.length
        ) {
          throw new Error("El servidor devolvió un catálogo de evaluación no válido.");
        }
        if (!isRecord(evaluationPayload) || !Array.isArray(evaluationPayload.items)) {
          throw new Error("El servidor devolvió evaluaciones con un formato no válido.");
        }
        const evaluationItems = evaluationPayload.items.filter(isEvaluation);
        if (evaluationItems.length !== evaluationPayload.items.length) {
          throw new Error("El servidor devolvió evaluaciones con un formato no válido.");
        }
        if (!isSummary(summaryPayload)) throw new Error("El resumen de asistencia no es válido.");
        if (!active) return;
        setStudents(studentItems);
        setSessions(sessionItems);
        setIndicators(indicatorItems);
        setLevels(levelItems);
        setEvaluations(evaluationItems);
        setSummary(summaryPayload);
        setSelectedEnrollmentId((current) =>
          studentItems.some((student) => student.enrollmentId === current)
            ? current
            : studentItems[0]?.enrollmentId ?? ""
        );
        setSelectedIndicatorId((current) =>
          indicatorItems.some((indicator) => indicator.id === current)
            ? current
            : indicatorItems[0]?.id ?? ""
        );
        setSelectedLevelId((current) =>
          levelItems.some((level) => level.id === current)
            ? current
            : levelItems[0]?.id ?? ""
        );
      } catch (requestError) {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : "No fue posible cargar el grupo.");
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void loadGroupWorkspace();
    return () => { active = false; };
  }, [groupId, session]);

  useEffect(() => {
    setComment(selectedEvaluation?.comment ?? "");
    setSelectedLevelId(selectedEvaluation?.levelId ?? levels[0]?.id ?? "");
  }, [selectedEvaluation?.id, selectedEvaluation?.comment, selectedEvaluation?.levelId, levels]);

  async function openSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (session === null || groupId === "") return;
    setError("");
    setNotice("");
    setIsSaving(true);
    try {
      const base = `/api/educator/groups/${encodeURIComponent(groupId)}`;
      const created = await requestApi(`${base}/sessions`, session.accessToken, {
        method: "POST",
        body: JSON.stringify({ date: sessionDate })
      });
      if (!isSession(created)) throw new Error("La sesión devuelta no es válida.");
      const payload = await requestApi(
        `${base}/sessions/${encodeURIComponent(created.id)}/attendance`,
        session.accessToken
      );
      if (!isRecord(payload) || !Array.isArray(payload.items) || !payload.items.every(isStudent)) {
        throw new Error("La lista de asistencia no es válida.");
      }
      setSessions((current) => [created, ...current.filter((item) => item.id !== created.id)]);
      setSelectedSessionId(created.id);
      setStudents(payload.items);
      setSummary(await fetchGroupSummary(groupId, session.accessToken));
      setNotice(`Sesión del ${new Date(`${created.date}T12:00:00`).toLocaleDateString("es-CO")} lista para tomar asistencia.`);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No fue posible abrir la sesión.");
    } finally {
      setIsSaving(false);
    }
  }

  async function loadExistingSession(nextSessionId: string) {
    if (session === null || groupId === "" || nextSessionId === "") return;
    setSelectedSessionId(nextSessionId);
    setError("");
    setNotice("");
    try {
      const payload = await requestApi(
        `/api/educator/groups/${encodeURIComponent(groupId)}/sessions/${encodeURIComponent(nextSessionId)}/attendance`,
        session.accessToken
      );
      if (!isRecord(payload) || !Array.isArray(payload.items) || !payload.items.every(isStudent)) {
        throw new Error("La lista de asistencia no es válida.");
      }
      setStudents(payload.items);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No fue posible cargar la asistencia.");
    }
  }

  function updateAttendance(enrollmentId: string, status: AttendanceStatus) {
    setStudents((current) =>
      current.map((student) => student.enrollmentId === enrollmentId ? { ...student, status } : student)
    );
  }

  async function saveAttendance() {
    if (session === null || groupId === "" || selectedSessionId === "") return;
    setError("");
    setNotice("");
    setIsSaving(true);
    try {
      const exceptions = students
        .filter((student) => student.status !== undefined && student.status !== "PRESENTE")
        .map((student) => ({ enrollmentId: student.enrollmentId, status: student.status }));
      const payload = await requestApi(
        `/api/educator/groups/${encodeURIComponent(groupId)}/sessions/${encodeURIComponent(selectedSessionId)}/attendance`,
        session.accessToken,
        { method: "PUT", body: JSON.stringify({ exceptions }) }
      );
      if (!isRecord(payload) || !Array.isArray(payload.items) || !payload.items.every(isStudent)) {
        throw new Error("La respuesta de asistencia no es válida.");
      }
      setStudents(payload.items);
      setSummary(await fetchGroupSummary(groupId, session.accessToken));
      setNotice("Asistencia guardada. Puedes volver a esta sesión para corregirla.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No fue posible guardar la asistencia.");
    } finally {
      setIsSaving(false);
    }
  }

  async function saveEvaluation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (session === null || groupId === "" || selectedEnrollmentId === "" || selectedIndicatorId === "" || selectedLevelId === "") return;
    setError("");
    setNotice("");
    setIsSaving(true);
    try {
      const payload = await requestApi(
        `/api/educator/groups/${encodeURIComponent(groupId)}/evaluations`,
        session.accessToken,
        {
          method: "POST",
          body: JSON.stringify({
            enrollmentId: selectedEnrollmentId,
            indicatorId: selectedIndicatorId,
            levelId: selectedLevelId,
            comment
          })
        }
      );
      if (!isRecord(payload) || typeof payload.id !== "string") {
        throw new Error("La respuesta de evaluación no es válida.");
      }
      const evaluationPayload = await requestApi(
        `/api/educator/groups/${encodeURIComponent(groupId)}/evaluations`,
        session.accessToken
      );
      if (!isRecord(evaluationPayload) || !Array.isArray(evaluationPayload.items) || !evaluationPayload.items.every(isEvaluation)) {
        throw new Error("El listado de evaluaciones no es válido.");
      }
      setEvaluations(evaluationPayload.items);
      setNotice("Evaluación guardada.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No fue posible guardar la evaluación.");
    } finally {
      setIsSaving(false);
    }
  }

  const inputClass =
    "w-full rounded-xl border border-ink/20 bg-white px-3 py-3 outline-none focus:border-indigo focus:ring-2 focus:ring-indigo/20";

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-cream px-5 py-8 text-ink sm:px-8 lg:px-10">
      <div className="mx-auto max-w-6xl">
        <Link className="inline-flex items-center gap-2 text-sm font-semibold text-indigo/75 hover:text-indigo" to="/inicio">
          <ArrowLeft size={16} aria-hidden="true" /> Volver al inicio
        </Link>
        <header className="mt-7">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-terracotta">Espacio del educador</p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-indigo sm:text-4xl">Mis grupos</h1>
          <p className="mt-3 max-w-2xl leading-7 text-ink/70">
            Toma asistencia para el grupo completo, registra excepciones y actualiza las evaluaciones cualitativas.
          </p>
        </header>

        {error !== "" && <p className="mt-5 rounded-2xl bg-white p-4 text-sm text-red-800" role="alert">{error}</p>}
        {notice !== "" && <p aria-live="polite" className="mt-5 rounded-2xl bg-teal/10 p-4 text-sm text-ink" role="status">{notice}</p>}

        <section className="mt-7 rounded-3xl bg-white p-5 shadow-sm sm:p-7">
          <label className="mb-2 block text-sm font-semibold" htmlFor="educator-group">Grupo asignado</label>
          {isLoading && groups.length === 0 ? (
            <p aria-live="polite" className="text-sm text-ink/70" role="status">Cargando tus grupos...</p>
          ) : groups.length === 0 ? (
            <p aria-live="polite" className="text-sm text-ink/70" role="status">
              No tienes grupos activos asignados.
            </p>
          ) : (
            <select className={inputClass} id="educator-group" onChange={(event) => setGroupId(event.target.value)} value={groupId}>
              {groups.map((group) => (
                <option key={group.id} value={group.id}>{group.programName} · {group.name}</option>
              ))}
            </select>
          )}
          {selectedGroup !== undefined && (
            <div className="mt-4 grid gap-3 text-sm text-ink/70 sm:grid-cols-3">
              <p><span className="font-semibold text-ink">Salón:</span> {selectedGroup.classroom}</p>
              <p><span className="font-semibold text-ink">Horario:</span> {selectedGroup.scheduleDays.map((day) => dayLabels[day] ?? day).join(", ")}</p>
              <p><span className="font-semibold text-ink">Hora:</span> {selectedGroup.scheduleStart}–{selectedGroup.scheduleEnd}</p>
            </div>
          )}
        </section>

        {selectedGroup !== undefined && !isLoading && (
          <>
            <section aria-label="Resumen del grupo" className="mt-5 grid gap-3 sm:grid-cols-4">
              <SummaryCard label="Estudiantes activos" value={String(students.length)} />
              <SummaryCard label="Sesiones registradas" value={String(summary?.totalSessions ?? 0)} />
              <SummaryCard label="Asistencia" value={`${summary?.attendancePercentage ?? 0}%`} />
              <SummaryCard label="Ausencias" value={String(summary?.absent ?? 0)} />
            </section>

            <div className="mt-7 flex flex-wrap gap-2" role="group" aria-label="Herramientas del grupo">
              <button
                aria-pressed={activeTab === "attendance"}
                className={`rounded-full px-5 py-3 text-sm font-semibold ${activeTab === "attendance" ? "bg-indigo text-white" : "bg-white text-indigo"}`}
                onClick={() => setActiveTab("attendance")}
                type="button"
              >
                Asistencia
              </button>
              <button
                aria-pressed={activeTab === "evaluation"}
                className={`rounded-full px-5 py-3 text-sm font-semibold ${activeTab === "evaluation" ? "bg-indigo text-white" : "bg-white text-indigo"}`}
                onClick={() => setActiveTab("evaluation")}
                type="button"
              >
                Evaluaciones
              </button>
            </div>

            {activeTab === "attendance" ? (
              <section className="mt-4 rounded-3xl bg-white p-5 shadow-sm sm:p-7">
                <h2 className="font-display text-2xl font-semibold text-indigo">Asistencia del grupo</h2>
                <p className="mt-2 text-sm leading-6 text-ink/70">
                  Todos quedan presentes por defecto. Marca solo ausencias o estudiantes excusados y guarda una sola vez.
                </p>
                <form className="mt-5 flex flex-wrap items-end gap-3" onSubmit={openSession}>
                  <div className="min-w-[220px] flex-1">
                    <label className="mb-2 block text-sm font-semibold" htmlFor="session-date">Fecha de clase</label>
                    <input className={inputClass} id="session-date" onChange={(event) => setSessionDate(event.target.value)} required type="date" value={sessionDate} />
                  </div>
                  <button className="rounded-full bg-indigo px-5 py-3 font-semibold text-white disabled:opacity-50" disabled={isSaving} type="submit">
                    Abrir o crear sesión
                  </button>
                </form>
                {sessions.length > 0 && (
                  <div className="mt-4 max-w-md">
                    <label className="mb-2 block text-sm font-semibold" htmlFor="existing-session">Corregir una sesión anterior</label>
                    <select className={inputClass} id="existing-session" onChange={(event) => void loadExistingSession(event.target.value)} value={selectedSessionId}>
                      <option value="">Selecciona una sesión</option>
                      {sessions.map((item) => (
                        <option key={item.id} value={item.id}>{new Date(`${item.date}T12:00:00`).toLocaleDateString("es-CO")}</option>
                      ))}
                    </select>
                  </div>
                )}
                {selectedSessionId !== "" && (
                  <>
                    <div className="mt-5 overflow-hidden rounded-2xl border border-ink/10">
                      {students.length === 0 ? (
                        <p aria-live="polite" className="p-5 text-sm text-ink/70" role="status">
                          El grupo no tiene estudiantes activos para esta sesión.
                        </p>
                      ) : (
                        <ul className="divide-y divide-ink/10">
                          {students.map((student) => (
                            <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5" key={student.enrollmentId}>
                              <span className="flex items-center gap-3 font-medium"                              >
                                <Users className="text-indigo/60" size={18} aria-hidden="true" />
                                <span>
                                  {student.fullName}
                                  {student.attendancePercentage !== undefined && (
                                    <span className="ml-2 text-xs font-normal text-ink/70">
                                      {student.attendancePercentage}% asistencia histórica
                                    </span>
                                  )}
                                </span>
                              </span>
                              <select
                                aria-label={`Asistencia de ${student.fullName}`}
                                className="rounded-lg border border-ink/20 bg-white px-3 py-2 text-sm"
                                onChange={(event) => {
                                  if (isAttendanceStatus(event.target.value)) {
                                    updateAttendance(student.enrollmentId, event.target.value);
                                  }
                                }}
                                value={student.status ?? "PRESENTE"}
                              >
                                {Object.entries(attendanceLabels).map(([status, label]) => (
                                  <option key={status} value={status}>{label}</option>
                                ))}
                              </select>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <button
                      className="mt-5 rounded-full bg-terracotta px-6 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                      disabled={isSaving || students.length === 0}
                      onClick={() => void saveAttendance()}
                      type="button"
                    >
                      {isSaving ? "Guardando..." : "Guardar asistencia"}
                    </button>
                  </>
                )}
              </section>
            ) : (
              <section className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <form className="rounded-3xl bg-white p-5 shadow-sm sm:p-7" onSubmit={saveEvaluation}>
                  <h2 className="font-display text-2xl font-semibold text-indigo">Evaluación cualitativa</h2>
                  <p className="mt-2 text-sm leading-6 text-ink/70">Selecciona un estudiante, un indicador y el nivel alcanzado.</p>
                  <div className="mt-5 space-y-4">
                    <SelectField
                      id="evaluation-student"
                      label="Estudiante"
                      value={selectedEnrollmentId}
                      onChange={setSelectedEnrollmentId}
                      options={students.map((student) => ({ value: student.enrollmentId, label: student.fullName }))}
                    />
                    <SelectField
                      id="evaluation-indicator"
                      label="Indicador"
                      value={selectedIndicatorId}
                      onChange={setSelectedIndicatorId}
                      options={indicators.map((indicator) => ({ value: indicator.id, label: indicator.name }))}
                    />
                    {indicators.find((indicator) => indicator.id === selectedIndicatorId) !== undefined && (
                      <p className="-mt-2 text-xs leading-5 text-ink/70">
                        {indicators.find((indicator) => indicator.id === selectedIndicatorId)?.description}
                      </p>
                    )}
                    <SelectField
                      id="evaluation-level"
                      label="Nivel"
                      value={selectedLevelId}
                      onChange={setSelectedLevelId}
                      options={levels.map((level) => ({ value: level.id, label: level.name }))}
                    />
                    <div>
                      <label className="mb-2 block text-sm font-semibold" htmlFor="evaluation-comment">Observación (opcional)</label>
                      <textarea
                        className={`${inputClass} min-h-28 resize-y`}
                        id="evaluation-comment"
                        maxLength={1000}
                        onChange={(event) => setComment(event.target.value)}
                        value={comment}
                      />
                    </div>
                    <button
                      className="rounded-full bg-indigo px-6 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                      disabled={isSaving || students.length === 0 || indicators.length === 0 || levels.length === 0}
                      type="submit"
                    >
                      {isSaving ? "Guardando..." : selectedEvaluation === undefined ? "Guardar evaluación" : "Actualizar evaluación"}
                    </button>
                  </div>
                </form>
                <section className="rounded-3xl bg-white p-5 shadow-sm sm:p-7">
                  <h2 className="font-display text-2xl font-semibold text-indigo">Evaluaciones del grupo</h2>
                  {evaluations.length === 0 ? (
                    <p aria-live="polite" className="mt-4 text-sm text-ink/70" role="status">
                      Aún no hay evaluaciones registradas.
                    </p>
                  ) : (
                    <ul className="mt-4 divide-y divide-ink/10">
                      {evaluations.map((evaluation) => (
                        <li className="py-3" key={evaluation.id}>
                          <p className="font-semibold">{evaluation.studentName}</p>
                          <p className="mt-1 text-sm text-indigo">{evaluation.indicatorName} · {evaluation.levelName}</p>
                          {evaluation.comment !== "" && <p className="mt-1 text-sm text-ink/65">{evaluation.comment}</p>}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <article className="rounded-2xl bg-white p-5 shadow-sm">
      <p className="text-sm text-ink/65">{label}</p>
      <p className="mt-2 font-display text-2xl font-semibold text-indigo">{value}</p>
    </article>
  );
}

function SelectField({
  id,
  label,
  value,
  onChange,
  options
}: {
  id: string;
  label: string;
  value: string;
  onChange(value: string): void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <div>
      <label className="mb-2 block text-sm font-semibold" htmlFor={id}>{label}</label>
      <select className="w-full rounded-xl border border-ink/20 bg-white px-3 py-3 outline-none focus:border-indigo focus:ring-2 focus:ring-indigo/20" id={id} onChange={(event) => onChange(event.target.value)} required value={value}>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </div>
  );
}
