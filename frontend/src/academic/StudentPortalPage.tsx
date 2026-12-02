import { useEffect, useState, type FormEvent } from "react";
import type { ReactNode } from "react";
import { ArrowLeft, BookOpen, CalendarDays, MapPin, PencilLine, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

interface StudentProfile {
  id: string;
  fullName: string;
  documentId: string;
  birthDate: string;
  phone: string;
  email: string;
  address: string;
  neighborhood: string;
  cityOfOrigin: string;
  guardianName: string | null;
}

interface AcademicEvaluation {
  id: string;
  indicatorName: string;
  indicatorDescription: string;
  levelName: string;
  comment: string;
  createdAt: string;
}

interface AcademicEnrollment {
  enrollmentId: string;
  enrolledAt: string;
  programName: string;
  groupName: string;
  classroom: string;
  scheduleDays: string[];
  scheduleStart: string;
  scheduleEnd: string;
  educatorName: string;
  attendancePercentage: number;
  evaluations: AcademicEvaluation[];
}

interface AcademicProgress {
  student: StudentProfile;
  enrollments: AcademicEnrollment[];
}

interface ContactForm {
  phone: string;
  email: string;
  address: string;
  neighborhood: string;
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isProfile(value: unknown): value is StudentProfile {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.fullName === "string" &&
    typeof value.documentId === "string" &&
    typeof value.birthDate === "string" &&
    typeof value.phone === "string" &&
    typeof value.email === "string" &&
    typeof value.address === "string" &&
    typeof value.neighborhood === "string" &&
    typeof value.cityOfOrigin === "string" &&
    (value.guardianName === null || typeof value.guardianName === "string");
}

function isAcademicEvaluation(value: unknown): value is AcademicEvaluation {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.indicatorName === "string" &&
    typeof value.indicatorDescription === "string" &&
    typeof value.levelName === "string" &&
    typeof value.comment === "string" &&
    typeof value.createdAt === "string";
}

function isAcademicEnrollment(value: unknown): value is AcademicEnrollment {
  return isRecord(value) &&
    typeof value.enrollmentId === "string" &&
    typeof value.enrolledAt === "string" &&
    typeof value.programName === "string" &&
    typeof value.groupName === "string" &&
    typeof value.classroom === "string" &&
    Array.isArray(value.scheduleDays) &&
    value.scheduleDays.every((day) => typeof day === "string") &&
    typeof value.scheduleStart === "string" &&
    typeof value.scheduleEnd === "string" &&
    typeof value.educatorName === "string" &&
    typeof value.attendancePercentage === "number" &&
    Array.isArray(value.evaluations) &&
    value.evaluations.every(isAcademicEvaluation);
}

function isAcademicProgress(value: unknown): value is AcademicProgress {
  return isRecord(value) &&
    isProfile(value.student) &&
    Array.isArray(value.enrollments) &&
    value.enrollments.every(isAcademicEnrollment);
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

export function StudentPortalPage() {
  const { session } = useAuth();
  const [progress, setProgress] = useState<AcademicProgress | null>(null);
  const [contact, setContact] = useState<ContactForm>({
    phone: "",
    email: "",
    address: "",
    neighborhood: ""
  });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (session === null) return;
    const accessToken = session.accessToken;
    let active = true;
    async function loadProgress() {
      setIsLoading(true);
      setError("");
      try {
        const payload = await requestApi("/api/student/me/progress", accessToken);
        if (!isAcademicProgress(payload)) {
          throw new Error("El servidor devolvió un perfil académico no válido.");
        }
        if (active) {
          setProgress(payload);
          setContact({
            phone: payload.student.phone,
            email: payload.student.email,
            address: payload.student.address,
            neighborhood: payload.student.neighborhood
          });
        }
      } catch (requestError) {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : "No fue posible cargar tu progreso.");
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void loadProgress();
    return () => { active = false; };
  }, [session]);

  function updateContact<K extends keyof ContactForm>(key: K, value: ContactForm[K]) {
    setContact((current) => ({ ...current, [key]: value }));
  }

  async function saveContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (session === null) return;
    setError("");
    setNotice("");
    setIsSaving(true);
    try {
      const payload = await requestApi("/api/student/me/contact", session.accessToken, {
        method: "PATCH",
        body: JSON.stringify(contact)
      });
      if (!isRecord(payload) || !isProfile(payload.student) || progress === null) {
        throw new Error("El servidor devolvió los datos de contacto con un formato no válido.");
      }
      setProgress({ ...progress, student: payload.student });
      setContact({
        phone: payload.student.phone,
        email: payload.student.email,
        address: payload.student.address,
        neighborhood: payload.student.neighborhood
      });
      setNotice("Tus datos de contacto se actualizaron correctamente.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No fue posible actualizar tus datos.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-cream px-5 py-8 text-ink sm:px-8 lg:px-10">
      <div className="mx-auto max-w-6xl">
        <Link className="inline-flex items-center gap-2 text-sm font-semibold text-indigo/75 hover:text-indigo" to="/inicio">
          <ArrowLeft size={16} aria-hidden="true" /> Volver al inicio
        </Link>
        <header className="mt-7">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-terracotta">Espacio del estudiante</p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-indigo sm:text-4xl">Mi progreso académico</h1>
          <p className="mt-3 max-w-2xl leading-7 text-ink/70">
            Consulta tu matrícula, horario, asistencia y evaluaciones. Mantén actualizados tus datos de contacto.
          </p>
        </header>

        {error !== "" && <p className="mt-6 rounded-2xl bg-white p-4 text-sm text-red-800" role="alert">{error}</p>}
        {notice !== "" && <p aria-live="polite" className="mt-6 rounded-2xl bg-teal/10 p-4 text-sm" role="status">{notice}</p>}
        {isLoading ? (
          <p aria-live="polite" className="mt-8 rounded-3xl bg-white p-7 text-sm text-ink/70" role="status">
            Cargando tu información académica...
          </p>
        ) : progress !== null ? (
          <>
            <section className="mt-7 rounded-3xl bg-white p-6 shadow-sm sm:p-8">
              <div className="flex items-start gap-4">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-indigo/10 text-indigo">
                  <UserRound size={24} aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-terracotta">Perfil académico</p>
                  <h2 className="mt-1 font-display text-2xl font-semibold text-indigo">{progress.student.fullName}</h2>
                  <p className="mt-1 text-sm text-ink/65">Documento: {progress.student.documentId}</p>
                  <p className="mt-1 text-sm text-ink/65">
                    Lugar de origen: {progress.student.cityOfOrigin}
                    {progress.student.guardianName !== null && ` · Acudiente: ${progress.student.guardianName}`}
                  </p>
                </div>
              </div>
            </section>

            <section aria-label="Matrículas activas" className="mt-7">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-sm font-bold uppercase tracking-[0.14em] text-terracotta">Formación</p>
                  <h2 className="mt-1 font-display text-2xl font-semibold text-indigo">Mi matrícula</h2>
                </div>
                <span className="text-sm text-ink/70">{progress.enrollments.length} activa(s)</span>
              </div>
              {progress.enrollments.length === 0 ? (
                <p aria-live="polite" className="mt-4 rounded-3xl bg-white p-7 text-sm text-ink/70" role="status">
                  No tienes matrículas activas en este momento. Contacta al Centro Cultural para recibir orientación.
                </p>
              ) : (
                <div className="mt-4 grid gap-5">
                  {progress.enrollments.map((enrollment) => (
                    <article className="overflow-hidden rounded-3xl bg-white shadow-sm" key={enrollment.enrollmentId}>
                      <div className="bg-indigo px-6 py-5 text-white sm:px-8">
                        <p className="text-sm font-semibold text-white/75">{enrollment.programName}</p>
                        <h3 className="mt-1 font-display text-2xl font-semibold">{enrollment.groupName}</h3>
                        <p className="mt-2 text-sm text-white/80">
                          Matrícula desde {new Date(enrollment.enrolledAt).toLocaleDateString("es-CO")}
                        </p>
                      </div>
                      <div className="grid gap-6 p-6 sm:grid-cols-2 sm:p-8">
                        <div className="space-y-4">
                          <InfoLine icon={<MapPin size={18} aria-hidden="true" />} label="Salón" value={enrollment.classroom} />
                          <InfoLine
                            icon={<CalendarDays size={18} aria-hidden="true" />}
                            label="Horario"
                            value={`${enrollment.scheduleDays.map((day) => dayLabels[day] ?? day).join(", ")} · ${enrollment.scheduleStart}–${enrollment.scheduleEnd}`}
                          />
                          <InfoLine icon={<UserRound size={18} aria-hidden="true" />} label="Educador/a" value={enrollment.educatorName} />
                        </div>
                        <div className="rounded-2xl bg-cream p-5">
                          <div className="flex items-center justify-between gap-4">
                            <div>
                              <p className="text-sm font-semibold text-ink/70">Asistencia</p>
                              <p className="mt-1 text-sm text-ink/70">Las sesiones excusadas no se cuentan como ausencia.</p>
                            </div>
                            <span className="font-display text-3xl font-semibold text-indigo">{enrollment.attendancePercentage}%</span>
                          </div>
                          <div
                            aria-label={`Asistencia ${enrollment.attendancePercentage}%`}
                            className="mt-4 h-2.5 overflow-hidden rounded-full bg-indigo/10"
                            role="img"
                          >
                            <div className="h-full rounded-full bg-teal" style={{ width: `${enrollment.attendancePercentage}%` }} />
                          </div>
                        </div>
                        <div className="sm:col-span-2">
                          <div className="flex items-center gap-2">
                            <BookOpen className="text-terracotta" size={19} aria-hidden="true" />
                            <h4 className="font-semibold text-indigo">Evaluaciones cualitativas</h4>
                          </div>
                          {enrollment.evaluations.length === 0 ? (
                            <p className="mt-3 rounded-xl bg-cream p-4 text-sm text-ink/65">
                              Todavía no hay evaluaciones registradas para esta matrícula.
                            </p>
                          ) : (
                            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                              {enrollment.evaluations.map((evaluation) => (
                                <li className="rounded-2xl bg-cream p-4" key={evaluation.id}>
                                  <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div>
                                      <p className="font-semibold text-indigo">{evaluation.indicatorName}</p>
                                      <p className="mt-1 text-xs leading-5 text-ink/70">{evaluation.indicatorDescription}</p>
                                    </div>
                                    <span className="rounded-full bg-teal/15 px-3 py-1 text-xs font-semibold text-ink">{evaluation.levelName}</span>
                                  </div>
                                  {evaluation.comment !== "" && <p className="mt-3 text-sm leading-6 text-ink/75">{evaluation.comment}</p>}
                                  <p className="mt-3 text-xs text-ink/70">{new Date(evaluation.createdAt).toLocaleDateString("es-CO")}</p>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section className="mt-7 rounded-3xl bg-white p-6 shadow-sm sm:p-8">
              <div className="flex items-center gap-3">
                <PencilLine className="text-terracotta" size={21} aria-hidden="true" />
                <div>
                  <p className="text-sm font-bold uppercase tracking-[0.14em] text-terracotta">Autogestión</p>
                  <h2 className="mt-1 font-display text-2xl font-semibold text-indigo">Mis datos de contacto</h2>
                </div>
              </div>
              <form className="mt-6 grid gap-4 sm:grid-cols-2" onSubmit={saveContact}>
                <ContactField id="contact-phone" label="Teléfono" type="tel" value={contact.phone} onChange={(value) => updateContact("phone", value)} />
                <ContactField id="contact-email" label="Correo electrónico" type="email" value={contact.email} onChange={(value) => updateContact("email", value)} />
                <ContactField id="contact-address" label="Dirección" value={contact.address} onChange={(value) => updateContact("address", value)} />
                <ContactField id="contact-neighborhood" label="Barrio" value={contact.neighborhood} onChange={(value) => updateContact("neighborhood", value)} />
                <p className="text-xs leading-5 text-ink/70 sm:col-span-2">
                  Al actualizar el correo, también cambiará el correo que puedes usar para iniciar sesión. Tus datos académicos y personales no se modifican.
                </p>
                <button
                  className="rounded-full bg-indigo px-6 py-3 font-semibold text-white transition hover:bg-indigo/90 disabled:cursor-not-allowed disabled:opacity-50 sm:col-span-2 sm:justify-self-start"
                  disabled={isSaving}
                  type="submit"
                >
                  {isSaving ? "Guardando..." : "Guardar datos de contacto"}
                </button>
              </form>
            </section>
          </>
        ) : (
          <p aria-live="polite" className="mt-8 rounded-3xl bg-white p-7 text-sm text-ink/70" role="status">
            No se pudo cargar tu perfil académico.
          </p>
        )}
      </div>
    </main>
  );
}

function InfoLine({
  icon,
  label,
  value
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <p className="flex items-start gap-3 text-sm leading-6">
      <span className="mt-0.5 shrink-0 text-terracotta">{icon}</span>
      <span><span className="font-semibold">{label}:</span> {value}</span>
    </p>
  );
}

function ContactField({
  id,
  label,
  value,
  onChange,
  type = "text"
}: {
  id: string;
  label: string;
  value: string;
  onChange(value: string): void;
  type?: "text" | "email" | "tel";
}) {
  return (
    <div>
      <label className="mb-2 block text-sm font-semibold" htmlFor={id}>{label}</label>
      <input
        className="w-full rounded-xl border border-ink/20 px-3 py-3 outline-none focus:border-indigo focus:ring-2 focus:ring-indigo/20"
        id={id}
        onChange={(event) => onChange(event.target.value)}
        required
        type={type}
        value={value}
      />
    </div>
  );
}
