import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

interface EnrollmentGroup {
  id: string;
  groupName: string;
  programName: string;
  availableSeats: number;
}

interface RegistrationResult {
  studentId: string;
  enrollmentId: string;
  notificationStatus: "SENT" | "PENDING";
}

interface RegistrationForm {
  groupId: string;
  documentId: string;
  fullName: string;
  birthDate: string;
  phone: string;
  email: string;
  address: string;
  neighborhood: string;
  cityOfOrigin: string;
  gender: string;
  guardianName: string;
  privacyConsent: boolean;
}

const initialForm: RegistrationForm = {
  groupId: "",
  documentId: "",
  fullName: "",
  birthDate: "",
  phone: "",
  email: "",
  address: "",
  neighborhood: "",
  cityOfOrigin: "",
  gender: "",
  guardianName: "",
  privacyConsent: false
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isGroup(value: unknown): value is EnrollmentGroup {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.groupName === "string" &&
    typeof value.programName === "string" &&
    typeof value.availableSeats === "number"
  );
}

function isRegistrationResult(value: unknown): value is RegistrationResult {
  return (
    isRecord(value) &&
    typeof value.studentId === "string" &&
    typeof value.enrollmentId === "string" &&
    (value.notificationStatus === "SENT" || value.notificationStatus === "PENDING")
  );
}

function errorMessage(payload: unknown, fallback: string): string {
  return isRecord(payload) && typeof payload.error === "string" ? payload.error : fallback;
}

function isUnder18(birthDate: string): boolean {
  const [year, month, day] = birthDate.split("-").map(Number);
  const today = new Date();
  let age = today.getUTCFullYear() - year;
  const currentMonth = today.getUTCMonth() + 1;
  if (currentMonth < month || (currentMonth === month && today.getUTCDate() < day)) {
    age -= 1;
  }
  return age < 18;
}

export function StudentRegistrationPage() {
  const { session } = useAuth();
  const [form, setForm] = useState(initialForm);
  const [groups, setGroups] = useState<EnrollmentGroup[]>([]);
  const [error, setError] = useState("");
  const [isLoadingGroups, setIsLoadingGroups] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<RegistrationResult | null>(null);

  useEffect(() => {
    if (session === null) return;
    let active = true;
    async function loadGroups() {
      try {
        const response = await fetch("/api/groups", {
          headers: { Authorization: `Bearer ${session?.accessToken}` }
        });
        const payload: unknown = await response.json();
        if (!response.ok) throw new Error(errorMessage(payload, "No fue posible consultar los grupos."));
        if (!isRecord(payload) || !Array.isArray(payload.items) || !payload.items.every(isGroup)) {
          throw new Error("El servidor devolvió grupos con un formato no válido.");
        }
        if (active) setGroups(payload.items);
      } catch (requestError) {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : "No fue posible consultar los grupos.");
        }
      } finally {
        if (active) setIsLoadingGroups(false);
      }
    }
    void loadGroups();
    return () => { active = false; };
  }, [session]);

  const isMinor = form.birthDate !== "" && isUnder18(form.birthDate);

  function updateField<K extends keyof RegistrationForm>(key: K, value: RegistrationForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submitRegistration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (session === null) return;
    setError("");
    setResult(null);
    setIsSubmitting(true);
    try {
      const { guardianName, ...fields } = form;
      const response = await fetch("/api/students", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`
        },
        body: JSON.stringify({
          ...fields,
          ...(guardianName.trim() === "" ? {} : { guardianName })
        })
      });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload, "No fue posible completar la matrícula."));
      if (!isRegistrationResult(payload)) throw new Error("La respuesta de matrícula no es válida.");
      setResult(payload);
      setForm(initialForm);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No fue posible completar la matrícula.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const inputClass =
    "w-full rounded-xl border border-ink/20 bg-white px-3 py-3 outline-none focus:border-indigo focus:ring-2 focus:ring-indigo/20";

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-cream px-5 py-8 text-ink sm:px-8">
      <div className="mx-auto max-w-4xl">
        <Link className="inline-flex items-center gap-2 text-sm font-semibold text-indigo/75 hover:text-indigo" to="/inicio">
          <ArrowLeft size={16} aria-hidden="true" /> Volver al inicio
        </Link>
        <header className="mt-7">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-terracotta">Administración</p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-indigo sm:text-4xl">Matrícula de estudiante</h1>
          <p className="mt-3 max-w-2xl leading-7 text-ink/70">
            Registra los datos del estudiante y reserva un cupo. Las credenciales temporales se enviarán al correo indicado.
          </p>
        </header>

        <form
          aria-busy={isLoadingGroups || isSubmitting}
          className="mt-8 grid gap-5 rounded-3xl bg-white p-5 shadow-sm sm:grid-cols-2 sm:p-8"
          onSubmit={submitRegistration}
        >
          <div className="sm:col-span-2">
            <label className="mb-2 block text-sm font-semibold" htmlFor="enrollment-group">Programa y grupo</label>
            <select
              className={inputClass}
              id="enrollment-group"
              onChange={(event) => updateField("groupId", event.target.value)}
              required
              value={form.groupId}
            >
              <option value="">{isLoadingGroups ? "Cargando grupos..." : "Selecciona un grupo con cupos"}</option>
              {groups.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.programName} · {group.groupName} · {group.availableSeats} cupos
                </option>
              ))}
            </select>
            {isLoadingGroups ? (
              <p aria-live="polite" className="mt-2 text-sm text-ink/70" role="status">Cargando grupos disponibles...</p>
            ) : groups.length === 0 ? (
              <p aria-live="polite" className="mt-2 text-sm text-terracotta" role="status">
                No hay grupos activos con cupos disponibles.
              </p>
            ) : (
              <p className="mt-2 text-sm text-ink/70">
                {groups.length} grupos con cupos disponibles.
              </p>
            )}
          </div>
          <Field id="student-full-name" label="Nombre completo" value={form.fullName} onChange={(value) => updateField("fullName", value)} />
          <Field id="student-document" label="Documento" value={form.documentId} onChange={(value) => updateField("documentId", value)} />
          <Field id="student-birth-date" label="Fecha de nacimiento" type="date" value={form.birthDate} onChange={(value) => updateField("birthDate", value)} />
          <Field id="student-phone" label="Teléfono" type="tel" value={form.phone} onChange={(value) => updateField("phone", value)} />
          <Field id="student-email" label="Correo electrónico" type="email" value={form.email} onChange={(value) => updateField("email", value)} />
          <Field id="student-address" label="Dirección" value={form.address} onChange={(value) => updateField("address", value)} />
          <Field id="student-neighborhood" label="Barrio" value={form.neighborhood} onChange={(value) => updateField("neighborhood", value)} />
          <Field id="student-city" label="Ciudad de origen" value={form.cityOfOrigin} onChange={(value) => updateField("cityOfOrigin", value)} />
          <div>
            <label className="mb-2 block text-sm font-semibold" htmlFor="student-gender">Género</label>
            <select className={inputClass} id="student-gender" onChange={(event) => updateField("gender", event.target.value)} required value={form.gender}>
              <option value="">Selecciona una opción</option>
              <option value="Femenino">Femenino</option>
              <option value="Masculino">Masculino</option>
              <option value="No especifica">Prefiere no especificar</option>
              <option value="Otro">Otro</option>
            </select>
          </div>
          {isMinor && (
            <Field
              id="student-guardian"
              label="Nombre del acudiente"
              onChange={(value) => updateField("guardianName", value)}
              required
              value={form.guardianName}
            />
          )}
          <label className="flex items-start gap-3 text-sm leading-6 sm:col-span-2" htmlFor="privacy-consent">
            <input
              checked={form.privacyConsent}
              className="mt-1 size-4 accent-indigo"
              aria-describedby="privacy-consent-description"
              id="privacy-consent"
              onChange={(event) => updateField("privacyConsent", event.target.checked)}
              required
              type="checkbox"
            />
            <span id="privacy-consent-description">
              {isMinor
                ? "Confirmo que el acudiente autorizó el tratamiento de los datos personales del menor para gestionar su matrícula y participación."
                : "Confirmo que el estudiante autorizó el tratamiento de sus datos personales para gestionar su matrícula y participación."}{" "}
              Consulta el{" "}
              <Link
                className="font-semibold text-indigo underline underline-offset-4"
                rel="noreferrer"
                target="_blank"
                to="/privacidad"
              >
                aviso de privacidad (se abre en una pestaña nueva)
              </Link>{" "}
              y los{" "}
              <Link
                className="font-semibold text-indigo underline underline-offset-4"
                rel="noreferrer"
                target="_blank"
                to="/terminos"
              >
                términos de uso (se abre en una pestaña nueva)
              </Link>
              .
            </span>
          </label>
          {error !== "" && <p className="text-sm text-red-800 sm:col-span-2" role="alert">{error}</p>}
          {result !== null && (
            <p aria-live="polite" className="rounded-2xl bg-teal/10 p-4 text-sm leading-6 text-ink sm:col-span-2" role="status">
              Matrícula registrada. El correo de credenciales {result.notificationStatus === "SENT" ? "fue enviado." : "quedó pendiente y se reintentará."}
            </p>
          )}
          <button
            className="rounded-full bg-indigo px-5 py-3 font-semibold text-white transition hover:bg-indigo/90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo sm:col-span-2"
            disabled={isSubmitting || isLoadingGroups || groups.length === 0}
            type="submit"
          >
            {isSubmitting ? "Registrando matrícula..." : "Registrar matrícula"}
          </button>
        </form>
      </div>
    </main>
  );
}

function Field({
  id,
  label,
  value,
  onChange,
  type = "text",
  required = true
}: {
  id: string;
  label: string;
  value: string;
  onChange(value: string): void;
  type?: "text" | "date" | "email" | "tel";
  required?: boolean;
}) {
  return (
    <div>
      <label className="mb-2 block text-sm font-semibold" htmlFor={id}>{label}</label>
      <input
        className="w-full rounded-xl border border-ink/20 px-3 py-3 outline-none focus:border-indigo focus:ring-2 focus:ring-indigo/20"
        id={id}
        onChange={(event) => onChange(event.target.value)}
        required={required}
        type={type}
        value={value}
      />
    </div>
  );
}
