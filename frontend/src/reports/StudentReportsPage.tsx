import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Download, FileSpreadsheet, FileText } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

type ReportFormat = "csv" | "xlsx" | "pdf";

interface ReportRecord {
  studentId: string;
  fullName: string;
  documentId: string;
  email: string;
  phone: string;
  neighborhood: string;
  cityOfOrigin: string;
  gender: string;
  programName: string;
  groupName: string;
  enrollmentStatus: "ACTIVA" | "RETIRADA";
  enrolledAt: string;
}

interface ReportPage {
  items: ReportRecord[];
  total: number;
  page: number;
  pageSize: number;
}

interface Catalog {
  programs: Array<{ id: string; name: string }>;
  groups: Array<{ id: string; name: string; programId: string; programName: string }>;
  neighborhoods: string[];
  cities: string[];
  genders: string[];
}

interface ReportFilters {
  programId: string;
  groupId: string;
  neighborhood: string;
  cityOfOrigin: string;
  gender: string;
}

const emptyFilters: ReportFilters = {
  programId: "",
  groupId: "",
  neighborhood: "",
  cityOfOrigin: "",
  gender: ""
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isReportRecord(value: unknown): value is ReportRecord {
  return isRecord(value) &&
    typeof value.studentId === "string" &&
    typeof value.fullName === "string" &&
    typeof value.documentId === "string" &&
    typeof value.email === "string" &&
    typeof value.phone === "string" &&
    typeof value.neighborhood === "string" &&
    typeof value.cityOfOrigin === "string" &&
    typeof value.gender === "string" &&
    typeof value.programName === "string" &&
    typeof value.groupName === "string" &&
    (value.enrollmentStatus === "ACTIVA" || value.enrollmentStatus === "RETIRADA") &&
    typeof value.enrolledAt === "string";
}

function isReportPage(value: unknown): value is ReportPage {
  return isRecord(value) &&
    Array.isArray(value.items) &&
    value.items.every(isReportRecord) &&
    typeof value.total === "number" &&
    typeof value.page === "number" &&
    typeof value.pageSize === "number";
}

function isCatalog(value: unknown): value is Catalog {
  return isRecord(value) &&
    Array.isArray(value.programs) &&
    value.programs.every((item) =>
      isRecord(item) && typeof item.id === "string" && typeof item.name === "string"
    ) &&
    Array.isArray(value.groups) &&
    value.groups.every((item) =>
      isRecord(item) &&
      typeof item.id === "string" &&
      typeof item.name === "string" &&
      typeof item.programId === "string" &&
      typeof item.programName === "string"
    ) &&
    Array.isArray(value.neighborhoods) &&
    value.neighborhoods.every((item) => typeof item === "string") &&
    Array.isArray(value.cities) &&
    value.cities.every((item) => typeof item === "string") &&
    Array.isArray(value.genders) &&
    value.genders.every((item) => typeof item === "string");
}

function errorMessage(payload: unknown, fallback: string): string {
  return isRecord(payload) && typeof payload.error === "string" ? payload.error : fallback;
}

function createQuery(filters: ReportFilters, page?: number): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== "") query.set(key, value);
  }
  if (page !== undefined) query.set("page", String(page));
  return query.toString();
}

async function requestJson(path: string, token: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, { headers: { Authorization: `Bearer ${token}` } });
  } catch {
    throw new Error("No fue posible conectarse con la plataforma. Intenta de nuevo.");
  }
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("El servidor devolvió una respuesta no válida.");
  }
  if (!response.ok) throw new Error(errorMessage(payload, "No fue posible consultar el reporte."));
  return payload;
}

export function StudentReportsPage() {
  const { session } = useAuth();
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [filtersInForm, setFiltersInForm] = useState(emptyFilters);
  const [filters, setFilters] = useState(emptyFilters);
  const [reportPage, setReportPage] = useState<ReportPage | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [exportingFormat, setExportingFormat] = useState<ReportFormat | null>(null);

  useEffect(() => {
    if (session === null) return;
    const accessToken = session.accessToken;
    let active = true;
    async function loadCatalog() {
      try {
        const payload = await requestJson("/api/reports/catalog", accessToken);
        if (!isCatalog(payload)) throw new Error("El servidor devolvió opciones de filtro no válidas.");
        if (active) setCatalog(payload);
      } catch (requestError) {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : "No fue posible cargar los filtros.");
        }
      }
    }
    void loadCatalog();
    return () => { active = false; };
  }, [session]);

  useEffect(() => {
    if (session === null || catalog === null) return;
    const accessToken = session.accessToken;
    let active = true;
    async function loadPage() {
      setIsLoading(true);
      setError("");
      try {
        const query = createQuery(filters, pageNumber);
        const payload = await requestJson(`/api/reports/preview?${query}`, accessToken);
        if (!isReportPage(payload)) throw new Error("El servidor devolvió una página de reporte no válida.");
        if (active) setReportPage(payload);
      } catch (requestError) {
        if (active) {
          setReportPage(null);
          setError(requestError instanceof Error ? requestError.message : "No fue posible consultar el reporte.");
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void loadPage();
    return () => { active = false; };
  }, [catalog, filters, pageNumber, session]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPageNumber(1);
    setFilters({ ...filtersInForm });
  }

  async function download(format: ReportFormat) {
    if (session === null) return;
    setError("");
    setExportingFormat(format);
    try {
      const query = createQuery(filters);
      const response = await fetch(
        `/api/reports/export/${format}${query === "" ? "" : `?${query}`}`,
        { headers: { Authorization: `Bearer ${session.accessToken}` } }
      );
      if (!response.ok) {
        let payload: unknown;
        try {
          payload = await response.json();
        } catch {
          payload = null;
        }
        throw new Error(errorMessage(payload, "No fue posible generar el archivo."));
      }
      const file = await response.blob();
      const objectUrl = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `lucy-tejada-estudiantes-${new Date().toISOString().slice(0, 10)}.${format}`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1_000);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No fue posible generar el archivo.");
    } finally {
      setExportingFormat(null);
    }
  }

  function updateForm<K extends keyof ReportFilters>(key: K, value: ReportFilters[K]) {
    setFiltersInForm((current) => ({ ...current, [key]: value }));
  }

  const inputClass =
    "w-full rounded-xl border border-ink/20 bg-white px-3 py-3 outline-none focus:border-indigo focus:ring-2 focus:ring-indigo/20";

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-cream px-5 py-8 text-ink sm:px-8 lg:px-10">
      <div className="mx-auto max-w-7xl">
        <Link className="inline-flex items-center gap-2 text-sm font-semibold text-indigo/75 hover:text-indigo" to="/inicio">
          <ArrowLeft size={16} aria-hidden="true" /> Volver al inicio
        </Link>
        <header className="mt-7">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-terracotta">Administración</p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-indigo sm:text-4xl">Listado de estudiantes</h1>
          <p className="mt-3 max-w-2xl leading-7 text-ink/70">
            Filtra la información y descarga el mismo conjunto de resultados en CSV, Excel o PDF.
          </p>
        </header>

        <form
          className="mt-8 grid gap-4 rounded-3xl bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-3"
          onSubmit={applyFilters}
        >
          <FilterSelect
            id="report-program"
            label="Programa"
            value={filtersInForm.programId}
            className={inputClass}
            onChange={(value) => {
              updateForm("programId", value);
              updateForm("groupId", "");
            }}
            options={catalog?.programs.map((program) => ({ value: program.id, label: program.name })) ?? []}
          />
          <FilterSelect
            id="report-group"
            label="Grupo"
            value={filtersInForm.groupId}
            className={inputClass}
            onChange={(value) => updateForm("groupId", value)}
            options={catalog?.groups
              .filter((group) => filtersInForm.programId === "" || group.programId === filtersInForm.programId)
              .map((group) => ({ value: group.id, label: `${group.programName} · ${group.name}` })) ?? []}
          />
          <FilterSelect
            id="report-neighborhood"
            label="Barrio o zona"
            value={filtersInForm.neighborhood}
            className={inputClass}
            onChange={(value) => updateForm("neighborhood", value)}
            options={catalog?.neighborhoods.map((item) => ({ value: item, label: item })) ?? []}
          />
          <FilterSelect
            id="report-city"
            label="Ciudad de origen"
            value={filtersInForm.cityOfOrigin}
            className={inputClass}
            onChange={(value) => updateForm("cityOfOrigin", value)}
            options={catalog?.cities.map((item) => ({ value: item, label: item })) ?? []}
          />
          <FilterSelect
            id="report-gender"
            label="Género"
            value={filtersInForm.gender}
            className={inputClass}
            onChange={(value) => updateForm("gender", value)}
            options={catalog?.genders.map((item) => ({ value: item, label: item })) ?? []}
          />
          <div className="flex items-end">
            <button
              className="w-full rounded-full bg-indigo px-5 py-3 font-semibold text-white transition hover:bg-indigo/90 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={catalog === null}
              type="submit"
            >
              Aplicar filtros
            </button>
          </div>
        </form>

        <section aria-busy={isLoading} aria-label="Vista previa del listado" className="mt-6 overflow-hidden rounded-3xl bg-white shadow-sm">
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-ink/10 px-5 py-5 sm:px-6">
            <div>
              <h2 className="font-display text-xl font-semibold text-indigo">Vista previa</h2>
              <p className="mt-1 text-sm text-ink/70">
                {reportPage === null ? "Consulta los resultados filtrados." : `${reportPage.total} registros · página de ${reportPage.pageSize}`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <ExportButton
                format="csv"
                label="CSV"
                busy={exportingFormat === "csv"}
                disabled={exportingFormat !== null || reportPage === null || reportPage.total === 0}
                onClick={() => void download("csv")}
              />
              <ExportButton
                format="xlsx"
                label="Excel"
                busy={exportingFormat === "xlsx"}
                disabled={exportingFormat !== null || reportPage === null || reportPage.total === 0}
                onClick={() => void download("xlsx")}
              />
              <ExportButton
                format="pdf"
                label="PDF"
                busy={exportingFormat === "pdf"}
                disabled={exportingFormat !== null || reportPage === null || reportPage.total === 0}
                onClick={() => void download("pdf")}
              />
            </div>
          </header>
          {error !== "" ? (
            <p className="p-7 text-sm text-red-800" role="alert">{error}</p>
          ) : isLoading ? (
            <p aria-live="polite" className="p-7 text-sm text-ink/70" role="status">Cargando resultados...</p>
          ) : reportPage === null || reportPage.items.length === 0 ? (
            <p aria-live="polite" className="p-7 text-sm text-ink/70" role="status">
              No hay estudiantes que coincidan con los filtros.
            </p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1100px] border-collapse text-left text-sm">
                  <thead className="bg-indigo/5 text-xs uppercase tracking-wide text-ink/65">
                    <tr>
                      <th className="px-4 py-4 font-semibold">Estudiante</th>
                      <th className="px-4 py-4 font-semibold">Documento</th>
                      <th className="px-4 py-4 font-semibold">Contacto</th>
                      <th className="px-4 py-4 font-semibold">Barrio</th>
                      <th className="px-4 py-4 font-semibold">Ciudad</th>
                      <th className="px-4 py-4 font-semibold">Género</th>
                      <th className="px-4 py-4 font-semibold">Programa</th>
                      <th className="px-4 py-4 font-semibold">Grupo</th>
                      <th className="px-4 py-4 font-semibold">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink/10">
                    {reportPage.items.map((student) => (
                      <tr className="align-top" key={`${student.studentId}-${student.groupName}-${student.enrolledAt}`}>
                        <td className="px-4 py-4 font-medium">{student.fullName}</td>
                        <td className="px-4 py-4">{student.documentId}</td>
                        <td className="px-4 py-4">
                          <span className="block">{student.email}</span>
                          <span className="mt-1 block text-xs text-ink/70">{student.phone}</span>
                        </td>
                        <td className="px-4 py-4">{student.neighborhood}</td>
                        <td className="px-4 py-4">{student.cityOfOrigin}</td>
                        <td className="px-4 py-4">{student.gender}</td>
                        <td className="px-4 py-4">{student.programName}</td>
                        <td className="px-4 py-4">{student.groupName}</td>
                        <td className="px-4 py-4">
                          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${student.enrollmentStatus === "ACTIVA" ? "bg-teal/10 text-ink" : "bg-terracotta/10 text-ink"}`}>
                            {student.enrollmentStatus === "ACTIVA" ? "Activa" : "Retirada"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <footer className="flex items-center justify-between border-t border-ink/10 px-5 py-4 text-sm">
                <span className="text-ink/65">
                  {reportPage.total} registros · página {reportPage.page} de {Math.max(1, Math.ceil(reportPage.total / reportPage.pageSize))}
                </span>
                <div className="flex gap-2">
                  <button
                    aria-label="Página anterior"
                    className="rounded-full border border-ink/20 p-2 text-indigo disabled:cursor-not-allowed disabled:opacity-40"
                    disabled={pageNumber <= 1 || isLoading}
                    onClick={() => setPageNumber((current) => current - 1)}
                    type="button"
                  >
                    <ChevronLeft size={18} aria-hidden="true" />
                  </button>
                  <button
                    aria-label="Página siguiente"
                    className="rounded-full border border-ink/20 p-2 text-indigo disabled:cursor-not-allowed disabled:opacity-40"
                    disabled={reportPage.total <= pageNumber * reportPage.pageSize || isLoading}
                    onClick={() => setPageNumber((current) => current + 1)}
                    type="button"
                  >
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </div>
              </footer>
            </>
          )}
        </section>
      </div>
    </main>
  );
}

function FilterSelect({
  id,
  label,
  value,
  className,
  onChange,
  options
}: {
  id: string;
  label: string;
  value: string;
  className: string;
  onChange(value: string): void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <div>
      <label className="mb-2 block text-sm font-semibold" htmlFor={id}>{label}</label>
      <select className={className} id={id} onChange={(event) => onChange(event.target.value)} value={value}>
        <option value="">Todos</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </div>
  );
}

function ExportButton({
  format,
  label,
  busy,
  disabled,
  onClick
}: {
  format: ReportFormat;
  label: string;
  busy: boolean;
  disabled: boolean;
  onClick(): void;
}) {
  const Icon = format === "xlsx" ? FileSpreadsheet : format === "pdf" ? FileText : Download;
  return (
    <button
      className="inline-flex items-center gap-2 rounded-full border border-indigo/20 px-4 py-2.5 text-sm font-semibold text-indigo transition hover:bg-indigo/5 disabled:cursor-not-allowed disabled:opacity-45"
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      <Icon size={16} aria-hidden="true" />
      {busy ? "Generando..." : label}
    </button>
  );
}
