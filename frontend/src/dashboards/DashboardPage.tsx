import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowLeft,
  CalendarDays,
  ChartNoAxesCombined,
  UsersRound
} from "lucide-react";
import {
  BarChart,
  Bar as RechartsBar,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

interface DashboardFilters {
  programId: string;
  groupId: string;
  educatorId: string;
  from: string;
  to: string;
}

interface DashboardCatalog {
  programs: Array<{ id: string; name: string }>;
  groups: Array<{
    id: string;
    name: string;
    programId: string;
    programName: string;
    educatorId: string;
    educatorName: string;
  }>;
  educators: Array<{ id: string; name: string }>;
}

interface EnrollmentMetrics {
  summary: {
    enrollmentCount: number;
    studentCount: number;
    programCount: number;
    groupCount: number;
  };
  byProgram: Array<{ id: string; name: string; enrollmentCount: number }>;
  byGroup: Array<{
    id: string;
    name: string;
    programName: string;
    enrollmentCount: number;
  }>;
  byGender: Array<{ gender: string; studentCount: number }>;
}

interface AttendanceMetrics {
  summary: {
    attendanceRate: number;
    sessionCount: number;
    presentCount: number;
    absentCount: number;
    excusedCount: number;
  };
  byProgram: Array<{
    id: string;
    name: string;
    attendanceRate: number;
    presentCount: number;
    absentCount: number;
  }>;
  byGroup: Array<{
    id: string;
    name: string;
    programName: string;
    attendanceRate: number;
    presentCount: number;
    absentCount: number;
  }>;
  byEducator: Array<{
    id: string;
    name: string;
    attendanceRate: number;
    presentCount: number;
    absentCount: number;
  }>;
  byMonth: Array<{
    month: string;
    attendanceRate: number;
    presentCount: number;
    absentCount: number;
  }>;
}

interface DashboardOverview {
  enrollment: EnrollmentMetrics;
  attendance: AttendanceMetrics;
}

const emptyFilters: DashboardFilters = {
  programId: "",
  groupId: "",
  educatorId: "",
  from: "",
  to: ""
};

const chartColors = ["#2b2d6e", "#e4572e", "#f2b134", "#1b998b", "#7580b6", "#bc6d53"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function hasNumbers(value: Record<string, unknown>, keys: string[]): boolean {
  return keys.every((key) => typeof value[key] === "number");
}

function isNamedMetric(value: unknown): value is { id: string; name: string } {
  return isRecord(value) && typeof value.id === "string" && typeof value.name === "string";
}

function isCatalog(value: unknown): value is DashboardCatalog {
  return isRecord(value) &&
    Array.isArray(value.programs) &&
    value.programs.every((item) => isNamedMetric(item)) &&
    Array.isArray(value.groups) &&
    value.groups.every((item) =>
      isRecord(item) &&
      typeof item.id === "string" &&
      typeof item.name === "string" &&
      typeof item.programId === "string" &&
      typeof item.programName === "string" &&
      typeof item.educatorId === "string" &&
      typeof item.educatorName === "string"
    ) &&
    Array.isArray(value.educators) &&
    value.educators.every((item) => isNamedMetric(item));
}

function isEnrollmentMetrics(value: unknown): value is EnrollmentMetrics {
  if (!isRecord(value) || !isRecord(value.summary)) return false;
  const summary = value.summary;
  return hasNumbers(summary, ["enrollmentCount", "studentCount", "programCount", "groupCount"]) &&
    Array.isArray(value.byProgram) &&
    value.byProgram.every((item) =>
      isRecord(item) &&
      typeof item.id === "string" &&
      typeof item.name === "string" &&
      typeof item.enrollmentCount === "number"
    ) &&
    Array.isArray(value.byGroup) &&
    value.byGroup.every((item) =>
      isRecord(item) &&
      typeof item.id === "string" &&
      typeof item.name === "string" &&
      typeof item.programName === "string" &&
      typeof item.enrollmentCount === "number"
    ) &&
    Array.isArray(value.byGender) &&
    value.byGender.every((item) =>
      isRecord(item) && typeof item.gender === "string" && typeof item.studentCount === "number"
    );
}

function isAttendanceMetrics(value: unknown): value is AttendanceMetrics {
  if (!isRecord(value) || !isRecord(value.summary)) return false;
  const summary = value.summary;
  const isRateGroup = (item: unknown) =>
    isNamedMetric(item) &&
    isRecord(item) &&
    hasNumbers(item, ["attendanceRate", "presentCount", "absentCount"]);
  return hasNumbers(summary, [
    "attendanceRate",
    "sessionCount",
    "presentCount",
    "absentCount",
    "excusedCount"
  ]) &&
    Array.isArray(value.byProgram) &&
    value.byProgram.every(isRateGroup) &&
    Array.isArray(value.byGroup) &&
    value.byGroup.every((item) =>
      isRateGroup(item) && isRecord(item) && typeof item.programName === "string"
    ) &&
    Array.isArray(value.byEducator) &&
    value.byEducator.every(isRateGroup) &&
    Array.isArray(value.byMonth) &&
    value.byMonth.every((item) =>
      isRecord(item) &&
      typeof item.month === "string" &&
      hasNumbers(item, ["attendanceRate", "presentCount", "absentCount"])
    );
}

function isDashboardOverview(value: unknown): value is DashboardOverview {
  return isRecord(value) &&
    isEnrollmentMetrics(value.enrollment) &&
    isAttendanceMetrics(value.attendance);
}

function errorMessage(payload: unknown, fallback: string): string {
  return isRecord(payload) && typeof payload.error === "string" ? payload.error : fallback;
}

function createQuery(filters: DashboardFilters): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== "") query.set(key, value);
  }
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
  if (!response.ok) throw new Error(errorMessage(payload, "No fue posible cargar los indicadores."));
  return payload;
}

export function DashboardPage() {
  const { session } = useAuth();
  const [catalog, setCatalog] = useState<DashboardCatalog | null>(null);
  const [filtersInForm, setFiltersInForm] = useState(emptyFilters);
  const [filters, setFilters] = useState(emptyFilters);
  const [dashboard, setDashboard] = useState<DashboardOverview | null>(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (session === null) return;
    const token = session.accessToken;
    let active = true;
    async function loadCatalog() {
      try {
        const payload = await requestJson("/api/dashboards/catalog", token);
        if (!isCatalog(payload)) throw new Error("El servidor devolvió filtros no válidos.");
        if (active) setCatalog(payload);
      } catch (requestError) {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : "No fue posible cargar los filtros.");
          setIsLoading(false);
        }
      }
    }
    void loadCatalog();
    return () => { active = false; };
  }, [session]);

  useEffect(() => {
    if (session === null || catalog === null) return;
    const token = session.accessToken;
    let active = true;
    async function loadDashboard() {
      setIsLoading(true);
      setError("");
      try {
        const query = createQuery(filters);
        const payload = await requestJson(
          `/api/dashboards/overview${query === "" ? "" : `?${query}`}`,
          token
        );
        if (!isDashboardOverview(payload)) {
          throw new Error("El servidor devolvió indicadores no válidos.");
        }
        if (active) setDashboard(payload);
      } catch (requestError) {
        if (active) {
          setDashboard(null);
          setError(requestError instanceof Error ? requestError.message : "No fue posible cargar los indicadores.");
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void loadDashboard();
    return () => { active = false; };
  }, [catalog, filters, session]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFilters({ ...filtersInForm });
  }

  function updateForm<K extends keyof DashboardFilters>(key: K, value: DashboardFilters[K]) {
    setFiltersInForm((current) => ({ ...current, [key]: value }));
  }

  function resetFilters() {
    setFiltersInForm(emptyFilters);
    setFilters(emptyFilters);
  }

  const visibleGroups = catalog?.groups.filter((group) =>
    (filtersInForm.programId === "" || group.programId === filtersInForm.programId) &&
    (filtersInForm.educatorId === "" || group.educatorId === filtersInForm.educatorId)
  ) ?? [];
  const visibleEducators = catalog?.educators.filter((educator) =>
    (filtersInForm.programId === "" ||
      catalog.groups.some((group) =>
        group.programId === filtersInForm.programId && group.educatorId === educator.id
      )) &&
    (filtersInForm.groupId === "" ||
      catalog.groups.some((group) =>
        group.id === filtersInForm.groupId && group.educatorId === educator.id
      ))
  ) ?? [];
  const inputClass =
    "w-full rounded-xl border border-ink/20 bg-white px-3 py-3 outline-none focus:border-indigo focus:ring-2 focus:ring-indigo/20";
  const enrollment = dashboard?.enrollment;
  const attendance = dashboard?.attendance;

  return (
    <main className="min-h-screen bg-cream px-5 py-8 text-ink sm:px-8 lg:px-10">
      <div className="mx-auto max-w-7xl">
        <Link className="inline-flex items-center gap-2 text-sm font-semibold text-indigo/75 hover:text-indigo" to="/inicio">
          <ArrowLeft size={16} aria-hidden="true" /> Volver al inicio
        </Link>
        <header className="mt-7">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-terracotta">Administración</p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-indigo sm:text-4xl">Dashboards</h1>
          <p className="mt-3 max-w-2xl leading-7 text-ink/70">
            Explora matrícula y asistencia con indicadores agrupados desde los registros académicos.
          </p>
        </header>

        <form
          className="mt-8 grid gap-4 rounded-3xl bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-3"
          onSubmit={applyFilters}
        >
          <FilterSelect
            id="dashboard-program"
            label="Programa"
            value={filtersInForm.programId}
            className={inputClass}
            onChange={(value) => {
              updateForm("programId", value);
              updateForm("groupId", "");
              updateForm("educatorId", "");
            }}
            options={catalog?.programs.map((program) => ({ value: program.id, label: program.name })) ?? []}
          />
          <FilterSelect
            id="dashboard-group"
            label="Grupo"
            value={filtersInForm.groupId}
            className={inputClass}
            onChange={(value) => updateForm("groupId", value)}
            options={visibleGroups.map((group) => ({
              value: group.id,
              label: `${group.programName} · ${group.name}`
            }))}
          />
          <FilterSelect
            id="dashboard-educator"
            label="Educador"
            value={filtersInForm.educatorId}
            className={inputClass}
            onChange={(value) => {
              updateForm("educatorId", value);
              updateForm("groupId", "");
            }}
            options={visibleEducators.map((educator) => ({
              value: educator.id,
              label: educator.name
            }))}
          />
          <DateFilter
            id="dashboard-from"
            label="Desde"
            value={filtersInForm.from}
            max={filtersInForm.to}
            className={inputClass}
            onChange={(value) => updateForm("from", value)}
          />
          <DateFilter
            id="dashboard-to"
            label="Hasta"
            value={filtersInForm.to}
            min={filtersInForm.from}
            className={inputClass}
            onChange={(value) => updateForm("to", value)}
          />
          <div className="flex items-end gap-3">
            <button
              className="w-full rounded-full bg-indigo px-5 py-3 font-semibold text-white transition hover:bg-indigo/90 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={catalog === null}
              type="submit"
            >
              Aplicar filtros
            </button>
            <button
              className="rounded-full border border-indigo/20 px-5 py-3 font-semibold text-indigo transition hover:bg-indigo/5"
              onClick={resetFilters}
              type="button"
            >
              Limpiar
            </button>
          </div>
        </form>

        {error !== "" && (
          <p aria-live="polite" className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert">
            {error}
          </p>
        )}
        {isLoading ? (
          <p className="mt-8 rounded-3xl bg-white p-8 text-sm text-ink/65">Cargando indicadores...</p>
        ) : dashboard === null ? (
          <p className="mt-8 rounded-3xl bg-white p-8 text-sm text-ink/65">
            Los demás módulos de la plataforma siguen disponibles mientras se recupera el dashboard.
          </p>
        ) : (
          <>
            <section aria-label="Indicadores principales" className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard
                icon={<UsersRound size={20} aria-hidden="true" />}
                label="Matrículas activas"
                value={enrollment?.summary.enrollmentCount ?? 0}
                detail={`${enrollment?.summary.studentCount ?? 0} estudiantes únicos`}
              />
              <KpiCard
                icon={<ChartNoAxesCombined size={20} aria-hidden="true" />}
                label="Programas y grupos"
                value={`${enrollment?.summary.programCount ?? 0} / ${enrollment?.summary.groupCount ?? 0}`}
                detail="Con matrículas activas"
              />
              <KpiCard
                icon={<CalendarDays size={20} aria-hidden="true" />}
                label="Asistencia promedio"
                value={`${attendance?.summary.attendanceRate ?? 0}%`}
                detail={`${attendance?.summary.presentCount ?? 0} presentes · ${attendance?.summary.absentCount ?? 0} ausentes`}
              />
              <KpiCard
                icon={<CalendarDays size={20} aria-hidden="true" />}
                label="Sesiones"
                value={attendance?.summary.sessionCount ?? 0}
                detail={`${attendance?.summary.excusedCount ?? 0} registros excusados`}
              />
            </section>

            <section aria-labelledby="enrollment-heading" className="mt-10">
              <div className="mb-4">
                <p className="text-sm font-bold uppercase tracking-[0.14em] text-teal">Matrícula</p>
                <h2 className="mt-1 font-display text-2xl font-semibold text-indigo" id="enrollment-heading">
                  Inscripciones activas
                </h2>
              </div>
              <div className="grid gap-5 lg:grid-cols-2">
                <ChartPanel title="Matrículas por programa" description="Conteo de matrículas activas">
                  <HorizontalBarChart
                    data={enrollment?.byProgram ?? []}
                    dataKey="enrollmentCount"
                    labelKey="name"
                    label="Matrículas"
                    color={chartColors[0]}
                    height={320}
                  />
                </ChartPanel>
                <ChartPanel title="Estudiantes por género" description="Estudiantes únicos en los filtros aplicados">
                  {(enrollment?.byGender.length ?? 0) === 0 ? (
                    <ChartEmpty />
                  ) : (
                    <div aria-label="Distribución de estudiantes por género" className="h-80" role="img">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={enrollment?.byGender ?? []}
                            dataKey="studentCount"
                            nameKey="gender"
                            innerRadius={66}
                            outerRadius={104}
                            paddingAngle={3}
                          >
                            {(enrollment?.byGender ?? []).map((item, index) => (
                              <Cell fill={chartColors[index % chartColors.length]} key={item.gender} />
                            ))}
                          </Pie>
                          <Tooltip formatter={(value) => [value ?? 0, "Estudiantes"]} />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </ChartPanel>
                <div className="lg:col-span-2">
                  <ChartPanel title="Matrículas por grupo" description="Cada barra corresponde a un grupo y su programa">
                    <HorizontalBarChart
                      data={(enrollment?.byGroup ?? []).map((item) => ({
                        ...item,
                        chartLabel: `${item.programName} · ${item.name}`
                      }))}
                      dataKey="enrollmentCount"
                      labelKey="chartLabel"
                      label="Matrículas"
                      color={chartColors[1]}
                      height={Math.max(300, (enrollment?.byGroup.length ?? 0) * 34)}
                    />
                  </ChartPanel>
                </div>
              </div>
            </section>

            <section aria-labelledby="attendance-heading" className="mt-10">
              <div className="mb-4">
                <p className="text-sm font-bold uppercase tracking-[0.14em] text-terracotta">Asistencia</p>
                <h2 className="mt-1 font-display text-2xl font-semibold text-indigo" id="attendance-heading">
                  Participación en las sesiones
                </h2>
                <p className="mt-2 text-sm text-ink/65">
                  El porcentaje compara asistencias y ausencias; las sesiones excusadas no entran en el denominador.
                </p>
              </div>
              <div className="grid gap-5 lg:grid-cols-2">
                <ChartPanel title="Promedio por programa" description="Porcentaje de asistencia registrada">
                  <HorizontalBarChart
                    data={attendance?.byProgram ?? []}
                    dataKey="attendanceRate"
                    labelKey="name"
                    label="Asistencia (%)"
                    color={chartColors[2]}
                    height={320}
                    domain={[0, 100]}
                  />
                </ChartPanel>
                <ChartPanel title="Promedio por educador" description="Porcentaje de asistencia en sus grupos">
                  <HorizontalBarChart
                    data={attendance?.byEducator ?? []}
                    dataKey="attendanceRate"
                    labelKey="name"
                    label="Asistencia (%)"
                    color={chartColors[3]}
                    height={320}
                    domain={[0, 100]}
                  />
                </ChartPanel>
                <div className="lg:col-span-2">
                  <ChartPanel title="Promedio por grupo" description="Porcentaje de asistencia en cada grupo">
                    <HorizontalBarChart
                      data={(attendance?.byGroup ?? []).map((item) => ({
                        ...item,
                        chartLabel: `${item.programName} · ${item.name}`
                      }))}
                      dataKey="attendanceRate"
                      labelKey="chartLabel"
                      label="Asistencia (%)"
                      color={chartColors[4]}
                      height={Math.max(300, (attendance?.byGroup.length ?? 0) * 34)}
                      domain={[0, 100]}
                    />
                  </ChartPanel>
                </div>
                <div className="lg:col-span-2">
                  <ChartPanel title="Asistencia mensual" description="Porcentaje de asistencias sobre registros no excusados">
                    {(attendance?.byMonth.length ?? 0) === 0 ? (
                      <ChartEmpty />
                    ) : (
                      <div aria-label="Tendencia mensual de asistencia" className="h-80" role="img">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={attendance?.byMonth ?? []} margin={{ top: 16, right: 20, left: 0, bottom: 4 }}>
                            <CartesianGrid stroke="#1f22331a" strokeDasharray="4 4" />
                            <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                            <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} unit="%" />
                            <Tooltip formatter={(value) => [`${value ?? 0}%`, "Asistencia"]} />
                            <Line
                              dataKey="attendanceRate"
                              name="Asistencia"
                              stroke={chartColors[3]}
                              strokeWidth={3}
                              dot={{ r: 4 }}
                              activeDot={{ r: 6 }}
                              type="monotone"
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </ChartPanel>
                </div>
              </div>
            </section>
          </>
        )}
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

function DateFilter({
  id,
  label,
  value,
  min,
  max,
  className,
  onChange
}: {
  id: string;
  label: string;
  value: string;
  min?: string;
  max?: string;
  className: string;
  onChange(value: string): void;
}) {
  return (
    <div>
      <label className="mb-2 block text-sm font-semibold" htmlFor={id}>{label}</label>
      <input
        className={className}
        id={id}
        max={max}
        min={min}
        onChange={(event) => onChange(event.target.value)}
        type="date"
        value={value}
      />
    </div>
  );
}

function KpiCard({
  icon,
  label,
  value,
  detail
}: {
  icon: ReactNode;
  label: string;
  value: string | number;
  detail: string;
}) {
  return (
    <article className="rounded-3xl bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-ink/65">{label}</p>
        <span className="rounded-full bg-indigo/5 p-2 text-indigo">{icon}</span>
      </div>
      <p className="mt-4 font-display text-3xl font-semibold text-indigo">{value}</p>
      <p className="mt-1 text-sm text-ink/60">{detail}</p>
    </article>
  );
}

function ChartPanel({
  title,
  description,
  children
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <article className="rounded-3xl bg-white p-5 shadow-sm sm:p-6">
      <h3 className="font-display text-lg font-semibold text-indigo">{title}</h3>
      <p className="mt-1 text-sm text-ink/60">{description}</p>
      <div className="mt-4">{children}</div>
    </article>
  );
}

function HorizontalBarChart({
  data,
  dataKey,
  labelKey,
  label,
  color,
  height,
  domain
}: {
  data: Array<Record<string, string | number>>;
  dataKey: string;
  labelKey: string;
  label: string;
  color: string;
  height: number;
  domain?: [number, number];
}) {
  if (data.length === 0) return <ChartEmpty />;
  return (
    <div aria-label={label} className="w-full" role="img" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 18, left: 4, bottom: 4 }}>
          <CartesianGrid stroke="#1f22331a" strokeDasharray="4 4" />
          <XAxis
            allowDecimals={false}
            domain={domain}
            tick={{ fontSize: 12 }}
            type="number"
            unit={dataKey === "attendanceRate" ? "%" : undefined}
          />
          <YAxis
            dataKey={labelKey}
            interval={0}
            tick={{ fontSize: 11 }}
            type="category"
            width={150}
          />
          <Tooltip formatter={(value) => [value ?? 0, label]} />
          <RechartsBar dataKey={dataKey} fill={color} maxBarSize={24} radius={[0, 6, 6, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function ChartEmpty() {
  return (
    <div className="flex h-64 items-center justify-center rounded-2xl bg-cream text-center text-sm text-ink/60">
      No hay datos para los filtros seleccionados.
    </div>
  );
}
