import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

type AuditEventType = "LOGIN_SUCCESS" | "LOGIN_FAILED" | "PASSWORD_CHANGED" | "DATA_CHANGE";

interface AuditRecord {
  id: string;
  userId: string | null;
  eventType: AuditEventType;
  entity: string;
  entityId: string | null;
  ip: string | null;
  timestamp: string;
  details: string | null;
}

interface AuditPage {
  items: AuditRecord[];
  total: number;
  page: number;
  pageSize: number;
}

interface AuditFilters {
  eventType: string;
  from: string;
  to: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isAuditRecord(value: unknown): value is AuditRecord {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.id === "string" &&
    (value.userId === null || typeof value.userId === "string") &&
    (value.eventType === "LOGIN_SUCCESS" ||
      value.eventType === "LOGIN_FAILED" ||
      value.eventType === "PASSWORD_CHANGED" ||
      value.eventType === "DATA_CHANGE") &&
    typeof value.entity === "string" &&
    (value.entityId === null || typeof value.entityId === "string") &&
    (value.ip === null || typeof value.ip === "string") &&
    typeof value.timestamp === "string" &&
    (value.details === null || typeof value.details === "string")
  );
}

function isAuditPage(value: unknown): value is AuditPage {
  return (
    isRecord(value) &&
    Array.isArray(value.items) &&
    value.items.every(isAuditRecord) &&
    typeof value.total === "number" &&
    typeof value.page === "number" &&
    typeof value.pageSize === "number"
  );
}

const eventLabels: Record<AuditEventType, string> = {
  LOGIN_SUCCESS: "Ingreso exitoso",
  LOGIN_FAILED: "Ingreso fallido",
  PASSWORD_CHANGED: "Cambio de clave",
  DATA_CHANGE: "Cambio de datos"
};

export function AuditLogPage() {
  const { session } = useAuth();
  const [eventType, setEventType] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [filters, setFilters] = useState<AuditFilters>({ eventType: "", from: "", to: "" });
  const [page, setPage] = useState<AuditPage | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (session === null) {
      return;
    }

    const accessToken = session.accessToken;
    let active = true;
    async function loadAuditPage() {
      setIsLoading(true);
      setError("");
      const query = new URLSearchParams({ page: String(pageNumber) });
      if (filters.eventType !== "") query.set("eventType", filters.eventType);
      if (filters.from !== "") query.set("from", filters.from);
      if (filters.to !== "") query.set("to", filters.to);

      try {
        const response = await fetch(`/api/audit?${query.toString()}`, {
          headers: { Authorization: `Bearer ${accessToken}` }
        });
        const payload: unknown = await response.json();
        if (!response.ok) {
          const message = isRecord(payload) && typeof payload.error === "string"
            ? payload.error
            : "No fue posible consultar la auditoría.";
          throw new Error(message);
        }
        if (!isAuditPage(payload)) {
          throw new Error("El servidor devolvió un listado de auditoría no válido.");
        }
        if (active) {
          setPage(payload);
        }
      } catch (requestError) {
        if (active) {
          setError(requestError instanceof Error
            ? requestError.message
            : "No fue posible consultar la auditoría.");
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void loadAuditPage();
    return () => {
      active = false;
    };
  }, [filters, pageNumber, session]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPageNumber(1);
    setFilters({ eventType, from, to });
  }

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-cream px-5 py-8 text-ink sm:px-8 lg:px-10">
      <div className="mx-auto max-w-7xl">
        <Link className="inline-flex items-center gap-2 text-sm font-semibold text-indigo/75 hover:text-indigo" to="/inicio">
          <ArrowLeft size={16} aria-hidden="true" /> Volver al inicio
        </Link>
        <header className="mt-7">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-terracotta">Administración</p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-indigo sm:text-4xl">Registro de auditoría</h1>
          <p className="mt-3 max-w-2xl leading-7 text-ink/70">
            Consulta los ingresos y cambios registrados en la plataforma.
          </p>
        </header>

        <form
          className="mt-8 grid gap-4 rounded-3xl bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_auto] lg:items-end"
          onSubmit={applyFilters}
        >
          <div>
            <label className="mb-2 block text-sm font-semibold" htmlFor="event-type">Tipo de evento</label>
            <select
              className="w-full rounded-xl border border-ink/20 bg-white px-3 py-3 outline-none focus:border-indigo focus:ring-2 focus:ring-indigo/20"
              id="event-type"
              onChange={(event) => setEventType(event.target.value)}
              value={eventType}
            >
              <option value="">Todos los eventos</option>
              <option value="LOGIN_SUCCESS">Ingreso exitoso</option>
              <option value="LOGIN_FAILED">Ingreso fallido</option>
              <option value="PASSWORD_CHANGED">Cambio de clave</option>
              <option value="DATA_CHANGE">Cambio de datos</option>
            </select>
          </div>
          <div>
            <label className="mb-2 block text-sm font-semibold" htmlFor="date-from">Desde</label>
            <input
              className="w-full rounded-xl border border-ink/20 px-3 py-3 outline-none focus:border-indigo focus:ring-2 focus:ring-indigo/20"
              id="date-from"
              onChange={(event) => setFrom(event.target.value)}
              type="date"
              value={from}
            />
          </div>
          <div>
            <label className="mb-2 block text-sm font-semibold" htmlFor="date-to">Hasta</label>
            <input
              className="w-full rounded-xl border border-ink/20 px-3 py-3 outline-none focus:border-indigo focus:ring-2 focus:ring-indigo/20"
              id="date-to"
              onChange={(event) => setTo(event.target.value)}
              type="date"
              value={to}
            />
          </div>
          <button
            className="rounded-full bg-indigo px-5 py-3 font-semibold text-white transition hover:bg-indigo/90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo"
            type="submit"
          >
            Aplicar filtros
          </button>
        </form>

        <section aria-busy={isLoading} aria-label="Eventos de auditoría" className="mt-6 overflow-hidden rounded-3xl bg-white shadow-sm">
          {isLoading ? (
            <p aria-live="polite" className="p-8 text-sm text-ink/70" role="status">Cargando eventos...</p>
          ) : error !== "" ? (
            <p className="p-8 text-sm text-red-800" role="alert">{error}</p>
          ) : page === null || page.items.length === 0 ? (
            <p aria-live="polite" className="p-8 text-sm text-ink/70" role="status">
              No hay eventos que coincidan con los filtros.
            </p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[850px] border-collapse text-left text-sm">
                  <thead className="bg-indigo/5 text-xs uppercase tracking-wide text-ink/65">
                    <tr>
                      <th className="px-5 py-4 font-semibold">Fecha y hora</th>
                      <th className="px-5 py-4 font-semibold">Evento</th>
                      <th className="px-5 py-4 font-semibold">Usuario</th>
                      <th className="px-5 py-4 font-semibold">Entidad</th>
                      <th className="px-5 py-4 font-semibold">IP</th>
                      <th className="px-5 py-4 font-semibold">Detalle</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink/10">
                    {page.items.map((item) => (
                      <tr key={item.id} className="align-top">
                        <td className="whitespace-nowrap px-5 py-4">{new Date(item.timestamp).toLocaleString("es-CO")}</td>
                        <td className="px-5 py-4 font-medium text-indigo">{eventLabels[item.eventType]}</td>
                        <td className="px-5 py-4">{item.userId ?? "Sin identificar"}</td>
                        <td className="px-5 py-4">{item.entity}</td>
                        <td className="px-5 py-4">{item.ip ?? "—"}</td>
                        <td className="max-w-xs whitespace-pre-wrap break-words px-5 py-4 text-ink/70">
                          {item.details ?? "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <footer className="flex items-center justify-between border-t border-ink/10 px-5 py-4 text-sm">
                <span className="text-ink/65">{page.total} eventos · página {page.page}</span>
                <div className="flex gap-2">
                  <button
                    aria-label="Página anterior"
                    className="rounded-full border border-ink/20 p-2 text-indigo disabled:cursor-not-allowed disabled:opacity-40"
                    disabled={pageNumber <= 1}
                    onClick={() => setPageNumber((current) => current - 1)}
                    type="button"
                  >
                    <ChevronLeft size={18} aria-hidden="true" />
                  </button>
                  <button
                    aria-label="Página siguiente"
                    className="rounded-full border border-ink/20 p-2 text-indigo disabled:cursor-not-allowed disabled:opacity-40"
                    disabled={page === null || pageNumber * page.pageSize >= page.total}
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
