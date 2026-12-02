# PROMPT MAESTRO — Plataforma de Gestión del Centro Cultural Lucy Tejada

> **Cómo usar este archivo:** pega todo el contenido como primer mensaje en tu asistente de código (Claude Code, Cursor, etc.). Luego avanza fase por fase escribiendo: **"Continúa con la Fase N"**. El asistente debe detenerse al final de cada fase y esperar confirmación.

---

## 0. ROL Y REGLAS DE TRABAJO

Actúa como **arquitecto y desarrollador full-stack senior**. Vas a construir, de forma guiada y por fases, un **MVP funcional y visualmente atractivo** de la plataforma de gestión académica y administrativa del **Centro Cultural Lucy Tejada (Pereira, Colombia)**.

**Reglas obligatorias:**

1. Trabaja **por fases**. Al terminar cada una: resume lo hecho, lista los archivos creados, indica cómo probarlo y **detente** esperando la orden de continuar.
2. **No inventes requisitos.** Si algo no está definido, usa el valor por defecto indicado en este documento y déjalo anotado como *supuesto* en `docs/SUPUESTOS.md`.
3. **No implementes infraestructura real de despliegue** (nube, balanceadores, CI/CD, réplicas). Todo corre en local con un solo comando. Lo que no se implemente se **documenta** en `docs/TACTICAS_PENDIENTES.md`.
4. Respeta la **arquitectura y patrones** de la sección 4: nada de lógica de negocio en controladores ni en el frontend.
5. El resultado debe verse **profesional y "vistoso"**: diseño cuidado, coherente, responsivo y con datos de ejemplo realistas (sección 8).
6. Todo el texto de la interfaz, mensajes de error y documentación va en **español de Colombia**. El código (nombres de clases, funciones, variables) va en **inglés**, con comentarios breves y útiles.
7. Cada fase termina con **criterios de aceptación verificables**. No des una fase por terminada si alguno falla.

---

## 1. CONTEXTO DEL NEGOCIO

El Centro Cultural Lucy Tejada es la principal sede que promueve y gestiona la actividad cultural en Pereira. Ofrece formación artística a cientos de estudiantes (incluyendo **menores de edad**). Hoy **no tiene plataforma propia**: depende del portal de inscripción de la Alcaldía, lo que limita su autonomía, deja registros fragmentados, obliga a controlar la asistencia a mano y vuelve lentos y poco confiables los reportes.

**Visión:** un MVP de referencia que permita una operación autónoma, transparente y basada en datos.
**Misión:** brindar a estudiantes, educadores y administrativos una plataforma web **segura, intuitiva y accesible** que centralice matrícula, asistencia y seguimiento académico, y genere reportes e indicadores en tiempo real.

**Programas formativos (7):** Laboratorio de Artes Visuales, Danza, Teatro, Cuerdas Pulsadas, Cuerdas Sinfónicas, Banda Músico Marcial, Coros.

**Actores (3 roles):** `ESTUDIANTE`, `EDUCADOR`, `ADMINISTRATIVO`.

**Objetivos de negocio:**
1. Unificar la información de estudiantes, programas y educadores en un solo sistema.
2. Permitir la matrícula con validación de cupos.
3. Registrar la asistencia en línea.
4. Reducir el tiempo de generación de reportes.
5. Ofrecer información en tiempo real para la toma de decisiones.

---

## 2. EXPECTATIVAS DEL RESULTADO FINAL

Al terminar todas las fases debe existir:

- Un repositorio con **frontend (SPA)**, **backend (API REST)** y **base de datos relacional** que se levantan con `npm install` + `npm run dev` (o un `docker compose up` opcional).
- Los **3 roles** funcionando con interfaz distinta cada uno.
- Un flujo completo demostrable: *matrícula → correo simulado con credenciales temporales → primer ingreso con cambio obligatorio de clave → consulta académica → asistencia del educador → evaluación cualitativa → reportes y dashboards del administrativo*.
- **Exportación real** a PDF, Excel (.xlsx) y CSV.
- **Dashboards** interactivos con gráficas.
- **Auditoría** de inicios de sesión y cambios de datos.
- **Pruebas automatizadas** de la lógica crítica.
- **Datos semilla** listos para una demostración de 10 minutos.
- Documentación: `README.md`, `docs/ARQUITECTURA.md`, `docs/SUPUESTOS.md`, `docs/TACTICAS_PENDIENTES.md`, `docs/MATRIZ_TRAZABILIDAD.md`.

**Fuera de alcance del MVP (solo documentar):** MFA, caché de catálogos, copias de seguridad automáticas, réplica de instancias, recordatorios diarios programados (`ReminderScheduler`, Fase 2), despliegue en nube, microservicios.

---

## 3. REQUERIMIENTOS

### 3.1 Funcionales (con prioridad)

| ID | Requerimiento | Prioridad MVP |
|----|---------------|---------------|
| RF-01 | **Usuarios y roles**: autenticación con 3 perfiles y permisos por rol y por recurso | Alta |
| RF-02 | **Matrícula**: registro de datos personales (nombre completo, documento, fecha de nacimiento, teléfono, correo, dirección, barrio, ciudad de origen, género), inscripción a programa/grupo con **validación de cupos** | Alta |
| RF-03 | **Credenciales por correo**: tras matrícula exitosa se envía usuario + clave temporal; en el primer ingreso se obliga a cambiarla con política de complejidad | Alta |
| RF-04 | **Consulta académica del estudiante**: matrícula actual, docente y grupo, salón, horario y progreso (asistencia + evaluación cualitativa) | Alta |
| RF-05 | **Actualización autónoma de datos** personales del estudiante (contacto, dirección) | Media |
| RF-06 | **Asistencia**: el educador registra asistencia de **un grupo completo** (todos PRESENTE por defecto, solo marca excepciones; meta < 1 min); se puede corregir después; consulta de resultados y porcentaje | Alta |
| RF-07 | **Evaluación cualitativa** por estudiante con indicadores definidos por el centro (configurables en BD) | Media |
| RF-08 | **Gestión de educadores**: ven sus programas, grupos asignados y listado de estudiantes; solo operan sobre sus grupos | Alta |
| RF-09 | **Listados filtrables** (administrativo): programa, grupo, barrio/zona, ciudad de origen, género; con paginación | Alta |
| RF-10 | **Reportes exportables**: PDF, Excel (.xlsx) y CSV sobre el listado filtrado | Alta |
| RF-11 | **Dashboards**: obligatorios *Matrícula* (por programa, grupo y género) y *Asistencia* (promedio por grupo, programa y educador; comparativa mensual). Opcionales (Fase 9): Geográfico, Evaluaciones, Programas, Deserción | Media |
| RF-12 | **Auditoría**: inicios de sesión (exitosos y fallidos) y creación/modificación de datos, con usuario, evento, fecha/hora e IP | Media |
| RF-13 | **Notificaciones**: correo de credenciales con reintentos (proveedor simulado). Recordatorios y alertas de horario quedan en Fase 2 | Media |

### 3.2 No funcionales

| ID | Atributo | Meta |
|----|----------|------|
| RNF-SEC | Seguridad | Hash **Argon2** (`mustChangePassword`), JWT con expiración corta, bloqueo tras N intentos fallidos (N configurable, por defecto 5), RBAC + política por recurso, HTTPS/TLS **documentado** para producción, auditoría |
| RNF-USA | Usabilidad | Interfaz intuitiva, responsiva (móvil, tablet, PC), menú distinto por rol, validación en tiempo real, mensajes claros ("el grupo no tiene cupos disponibles") |
| RNF-ACC | Accesibilidad | Buenas prácticas **WCAG 2.1 AA**: contraste, foco visible, etiquetas `aria`, navegación con teclado, `alt` en imágenes |
| RNF-PER | Rendimiento | Operaciones críticas < 3–4 s; reportes filtrados < 4 s; índices, paginación, agregaciones SQL, pool de conexiones |
| RNF-DIS | Disponibilidad | Colas con reintentos para correo y auditoría; control de concurrencia optimista en cupos; endpoint `/health`; **si falla reportes, matrícula y asistencia siguen funcionando** |
| RNF-MOD | Modificabilidad | Nuevo formato de exportación, dashboard o proveedor de correo = **una clase nueva**, sin tocar el núcleo |
| RNF-TST | Facilidad de prueba | Inyección de dependencias; pruebas de cupos, asistencia, deserción y accesos |
| RNF-LEG | Cumplimiento legal | **Ley 1581 de 2012 y Decreto 1377 de 2013**: aviso de privacidad y términos visibles; consentimiento (del acudiente en menores) al matricular |
| RNF-CMP | Compatibilidad | Chrome, Firefox, Edge y Safari; exportación en .xlsx, .pdf y .csv |

### 3.3 Restricciones
- Equipo de 4 estudiantes, tiempo limitado, stack conocido por todos (priorizar simplicidad).
- El MVP implementa seguridad, desempeño básico y facilidad de prueba; lo demás se documenta.

---

## 4. ARQUITECTURA (decisiones ya tomadas — no cambiar)

**Estilo:** monolito modular en capas, con frontend desacoplado. *(El documento ATAM habla de "microservicios / cloud"; para el MVP se resuelve como **un solo backend modular** con módulos aislados, lo que conserva el desacoplamiento sin la complejidad operativa.)*

**Elementos (C4 nivel 2):** Aplicación web (SPA) · API backend · Base de datos relacional.

### 4.1 Stack por defecto (puedes proponer otro solo si lo justificas)
- **Frontend:** React + Vite + TypeScript + Tailwind CSS + React Router + Recharts + lucide-react.
- **Backend:** Node.js + Express + TypeScript.
- **BD:** SQLite (vía `better-sqlite3` o Prisma) con esquema relacional equivalente a PostgreSQL.
- **Seguridad:** `argon2`, `jsonwebtoken`, `zod` (validación).
- **Exportación:** `exceljs` (xlsx), `pdfkit` o `pdfmake` (PDF), CSV manual.
- **Pruebas:** Vitest (o Jest) + Supertest.
- **Correo:** proveedor simulado que escribe el mensaje en consola y en una bandeja visible en la UI de desarrollo (`/dev/outbox`).

### 4.2 Patrones obligatorios
| Patrón | Dónde | Atributo |
|--------|-------|----------|
| Capas **Controller → Service → Repository** | Todo el backend | MOD, TST |
| **MVC** (SPA = vista; sin reglas de negocio) | Frontend | USA |
| **Repository** (`BaseRepository<T>` + específicos) | Capa de datos | MOD, PER |
| **Strategy** | `ReportExporter` (Pdf/Excel/Csv) y `MetricsProvider<T>` (un proveedor por dashboard) | MOD |
| **Adapter** | `EmailProviderAdapter` → `SmtpMailSender` / `ConsoleMailSender` | MOD, DIS |
| **Middleware / cadena de responsabilidad** | `JwtAuthMiddleware` → `RoleAuthorizationMiddleware` → `AuditMiddleware` | SEC |

### 4.3 Módulos del backend (10) e interfaces principales
1. **Autenticación y roles** — `AuthService.authenticate / changePassword`, `JwtTokenProvider`, `PasswordHasher`, `ResourceAccessPolicy`.
2. **Estudiantes y matrícula** — `StudentService.registerNewStudent`, `EnrollmentService.enroll / withdraw / assignGroupWithCapacity`.
3. **Asistencia** — `AttendanceService.saveBulkAttendance / calculatePercentage / generateGroupSummary`.
4. **Evaluación cualitativa** — `EvaluationService.recordEvaluation / listIndicators`.
5. **Consulta académica** — `AcademicQueryService.getConsolidatedProgress`.
6. **Reportes y exportación** — `ReportService.generate / preview`, `ReportExporter.export`.
7. **Dashboards** — `DashboardService.build`, `MetricsProvider.compute`.
8. **Auditoría** — `AuditService.logLogin / logDataChange`, `AuditEventQueue`, `AuditWorker`.
9. **Notificaciones** — `NotificationService.sendTemporaryCredentials`, `EmailProviderAdapter.send`, `NotificationRetryQueue`.
10. **Acceso a datos** — `BaseRepository<T>`: `findById / findAll / save / delete`; `AnalyticsRepository` (agregaciones SQL); `ConnectionPoolConfig`.

### 4.4 Tácticas a implementar en el MVP
- **Seguridad:** Argon2 + JWT, `mustChangePassword`, `failedAttempts` + `locked`, RBAC + `ResourceAccessPolicy` (un educador solo opera en sus grupos; un estudiante solo ve lo suyo), auditoría con cola asíncrona en memoria.
- **Desempeño:** índices (grupo, fecha de clase, matrícula), agregaciones SQL, paginación de tamaño fijo, pool configurado.
- **Disponibilidad:** reintentos de correo, `version` en `GroupEntity` (concurrencia optimista: si dos matrículas compiten por el último cupo, la segunda falla con mensaje claro), `/health` opcional.
- **Modificabilidad:** configuración por variables de entorno (SMTP, pool, N intentos, umbral de deserción); programas, grupos, salones, horarios e indicadores como **datos en BD**.
- **Facilidad de prueba:** inyección de dependencias (mocks de repositorios, correo y auditoría) y script de datos semilla.

---

## 5. MODELO DE DATOS (mínimo)

`users` (id, email, username, password_hash, role, must_change_password, failed_attempts, locked, created_at)
`students` (id, user_id, document_id, full_name, birth_date, phone, email, address, neighborhood, city_of_origin, gender, guardian_name?, privacy_consent_at)
`educators` (id, user_id, full_name, document_id, phone, email)
`programs` (id, name, description, active)
`groups` (id, program_id, educator_id, name, classroom, schedule_days, schedule_start, schedule_end, capacity, **version**, active)
`enrollments` (id, student_id, group_id, status [ACTIVA|RETIRADA], enrolled_at)
`class_sessions` (id, group_id, date)
`attendance_records` (id, session_id, enrollment_id, status [PRESENTE|AUSENTE|EXCUSADO], updated_at)
`indicators` (id, program_id?, name, description)
`evaluation_levels` (id, name, order) — ej.: *En proceso, Satisfactorio, Destacado*
`evaluations` (id, enrollment_id, indicator_id, level_id, comment, educator_id, created_at)
`audit_logs` (id, user_id?, event_type, entity, entity_id, ip, timestamp, details)
`outbox_emails` (id, to, subject, body, status, attempts, created_at)

**Índices:** `groups(program_id)`, `enrollments(group_id, status)`, `class_sessions(group_id, date)`, `attendance_records(session_id)`, `audit_logs(timestamp)`.

---

## 6. MATRIZ DE PERMISOS

| Acción | ESTUDIANTE | EDUCADOR | ADMINISTRATIVO |
|--------|:---:|:---:|:---:|
| Ver su propia matrícula/progreso | ✅ | — | ✅ |
| Editar sus datos de contacto | ✅ | — | ✅ |
| Ver grupos y estudiantes asignados | — | ✅ (solo los suyos) | ✅ (todos) |
| Registrar asistencia / evaluación | — | ✅ (solo sus grupos) | — |
| Matricular estudiantes / gestionar catálogo | — | — | ✅ |
| Listados, filtros, exportaciones | — | — | ✅ |
| Dashboards | — | resumen de sus grupos | ✅ |
| Consultar auditoría | — | — | ✅ |

> La matrícula la ejecuta el **ADMINISTRATIVO** (o un formulario público de preinscripción, si el equipo decide habilitarlo; anótalo como supuesto).

---

## 7. PLAN PASO A PASO

### FASE 0 — Preparación y estructura
**Tareas:** crear monorepo (`/frontend`, `/backend`, `/docs`), configurar TypeScript, linter, scripts raíz (`dev`, `test`, `seed`), `.env.example`, `README` inicial y `docs/SUPUESTOS.md`.
**Aceptación:** `npm run dev` levanta ambos servicios y `GET /health` responde `ok`.

### FASE 1 — Base de datos y datos semilla
**Tareas:** esquema de la sección 5 con índices, `BaseRepository<T>`, repositorios específicos, `ConnectionPoolConfig`, script `seed` (sección 8).
**Aceptación:** `npm run seed` es repetible y deja los datos listos; consultas por grupo/fecha usan índices.

### FASE 2 — Seguridad y autenticación (RF-01, RNF-SEC)
**Tareas:** `PasswordHasher` (Argon2), `JwtTokenProvider`, `AuthService`, `JwtAuthMiddleware`, `RoleAuthorizationMiddleware`, `ResourceAccessPolicy`, bloqueo por intentos fallidos, cambio obligatorio de clave con política (mín. 10 caracteres, mayúscula, número y carácter especial). Pantallas: login y cambio de contraseña.
**Aceptación:** credencial temporal fuerza el cambio; N intentos fallidos bloquean la cuenta; un educador recibe 403 al tocar un grupo ajeno; ninguna contraseña aparece en texto plano.

### FASE 3 — Auditoría asíncrona (RF-12)
**Tareas:** `AuditEventQueue` en memoria, `AuditWorker`, `AuditService`, `AuditMiddleware`. Pantalla administrativa de consulta de auditoría con filtros.
**Aceptación:** logins exitosos/fallidos y cambios quedan registrados con usuario, evento, IP y hora **sin demorar** la respuesta; si el guardado falla, el evento sigue en la cola.

### FASE 4 — Estudiantes, matrícula y notificaciones (RF-02, RF-03, RF-13)
**Tareas:** `StudentService`, `EnrollmentService` con validación de cupos y **concurrencia optimista** (`version`), `EmailProviderAdapter` + `ConsoleMailSender`, `NotificationService` con `NotificationRetryQueue`, generación de usuario y clave temporal, consentimiento de datos (menores: acudiente). Bandeja `/dev/outbox`.
**Aceptación:** matrícula exitosa genera correo con credenciales; sin cupos devuelve "el grupo no tiene cupos disponibles"; dos matrículas simultáneas al último cupo → solo una pasa; si falla el correo, la matrícula **no** se revierte y se reintenta.

### FASE 5 — Asistencia y evaluación (RF-06, RF-07, RF-08)
**Tareas:** panel del educador (programas → grupos → estudiantes), pantalla de asistencia masiva (todos PRESENTE por defecto, solo se marcan excepciones, botón "Guardar" único, corrección posterior), `calculatePercentage`, `generateGroupSummary`, evaluación por indicador y nivel.
**Aceptación:** registrar un grupo de 20 estudiantes toma menos de 1 minuto con el flujo por defecto; el educador no ve ni modifica grupos ajenos.

### FASE 6 — Consulta académica del estudiante (RF-04, RF-05)
**Tareas:** `AcademicQueryService.getConsolidatedProgress` y portal del estudiante (matrícula actual, docente, grupo, salón, horario, % de asistencia, evaluaciones con indicadores) + edición de datos de contacto.
**Aceptación:** el estudiante solo ve sus datos; la vista carga en < 3 s.

### FASE 7 — Listados, filtros y exportación (RF-09, RF-10)
**Tareas:** `ReportService` + interfaz `ReportExporter` con `PdfExporter`, `ExcelExporter`, `CsvExporter` (Strategy). Filtros: programa, grupo, barrio, ciudad, género. Tabla paginada, vista previa y botones de descarga.
**Aceptación:** los 3 formatos descargan la **misma información filtrada**; agregar un formato nuevo solo exige una clase nueva; reporte filtrado < 4 s.

### FASE 8 — Dashboards (RF-11)
**Tareas:** `MetricsProvider<T>`, `DashboardService`, `AnalyticsRepository` (agregaciones SQL). Implementar **Matrícula** (barras por programa/grupo + dona por género) y **Asistencia** (promedio por grupo/programa/educador + línea mensual). Tarjetas KPI y filtros dinámicos.
**Aceptación:** cálculos hechos en SQL, no en memoria; si el módulo de reportes/dashboards falla, el resto de la plataforma sigue operativa (aislamiento con manejo de errores y mensaje amigable).

### FASE 9 — (Opcional) Dashboards adicionales
Geográfico (barrio/ciudad), Evaluaciones, Programas y **Deserción** (estudiantes que abandonaron vs. periodo anterior, según asistencia; umbral configurable). Cada uno = una nueva clase `MetricsProvider`.

### FASE 10 — Cumplimiento legal, accesibilidad y pulido
**Tareas:** aviso de privacidad y términos de uso visibles (pie de página + registro), revisión WCAG 2.1 AA (contraste, foco, teclado, `aria`), estados de carga/vacío/error, `/health`, README final.
**Aceptación:** navegación completa con teclado; contraste AA; aviso de privacidad accesible desde cualquier pantalla.

### FASE 11 — Pruebas y documentación final
**Tareas:** pruebas unitarias (con mocks por inyección) de: validación de cupos y concurrencia, porcentaje de asistencia, cálculo de deserción, `ResourceAccessPolicy`, bloqueo de cuenta; pruebas de integración de login y matrícula. Completar `docs/ARQUITECTURA.md`, `docs/TACTICAS_PENDIENTES.md` y `docs/MATRIZ_TRAZABILIDAD.md` (RF/RNF → módulo → prueba).
**Aceptación:** `npm test` en verde; matriz de trazabilidad sin requisitos huérfanos.

---

## 8. DISEÑO VISUAL ("VISTOSO") Y DATOS DE DEMO

### 8.1 Identidad visual
- **Tono:** cultural, cálido, moderno y limpio; evita el look genérico de "plantilla de admin".
- **Paleta sugerida (con tokens CSS/Tailwind):** índigo profundo `#2B2D6E` (primario), terracota `#E4572E` (acento), ámbar `#F2B134`, verde azulado `#1B998B`, fondo crema `#FAF7F2`, texto `#1F2233`. Verificar contraste AA.
- **Tipografía:** un título expresivo (p. ej. *Fraunces* o *Playfair Display*) + una sans legible para interfaz (p. ej. *Inter*). Con *fallbacks*.
- **Detalles:** tarjetas con esquinas redondeadas y sombra suave, iconografía de lucide-react, un icono/color distintivo por programa (danza, teatro, música, artes visuales), transiciones sutiles, *skeleton loaders*, modo claro (modo oscuro opcional).

### 8.2 Pantallas por rol
- **Público:** landing con la oferta de los 7 programas, aviso de privacidad, acceso a login.
- **Estudiante:** inicio con tarjetas de "Mi matrícula", horario semanal visual, progreso con barras y chips de evaluación.
- **Educador:** inicio con "Mis grupos de hoy", asistencia masiva tipo lista con *toggles*, evaluación por indicador con selector de nivel.
- **Administrativo:** barra lateral (Matrículas, Estudiantes, Reportes, Dashboards, Catálogo, Auditoría), tablas con filtros tipo "chips", botones Exportar PDF/Excel/CSV, dashboards con gráficas interactivas.
- **Menú y vistas distintas por rol**; navegación inferior en móvil.

### 8.3 Datos semilla (realistas, ficticios)
- 7 programas, ~15 grupos (con salón, horario y cupo; deja 1–2 grupos casi llenos para demostrar el control de cupos).
- 8 educadores, ~120 estudiantes (mezcla de menores y adultos; barrios reales de Pereira como Cuba, Dosquebradas-limítrofes, Centro, Álamos, Villa Santana, etc., y algunas ciudades de origen distintas).
- 3 meses de asistencia con patrones variados (algunos grupos con baja asistencia y 5–8 estudiantes en riesgo de deserción).
- Indicadores y niveles de evaluación por programa.
- Cuentas demo documentadas en el README (una por rol; las claves de demo no deben ser reutilizables en producción).

---

## 9. CRITERIOS GLOBALES DE CALIDAD

- [ ] Ninguna regla de negocio en controladores ni en componentes React.
- [ ] Los servicios dependen de **interfaces**, no de implementaciones concretas.
- [ ] Configuración sensible solo por variables de entorno.
- [ ] Validación de entradas en el backend (zod) y mensajes de error claros en español.
- [ ] Sin contraseñas, tokens ni datos personales en logs.
- [ ] Paginación en todos los listados.
- [ ] Interfaz responsiva verificada en 360 px, 768 px y 1280 px.
- [ ] Todas las tácticas no implementadas están en `docs/TACTICAS_PENDIENTES.md` con su justificación.

---

## 10. FORMATO DE RESPUESTA EN CADA FASE

Al terminar cada fase responde exactamente con:

1. **Resumen** (3–5 líneas).
2. **Archivos creados/modificados** (lista).
3. **Cómo probarlo** (comandos y pasos).
4. **Criterios de aceptación** (✅/❌ uno por uno).
5. **Supuestos o pendientes** nuevos.
6. **Siguiente fase:** pregunta si continúas.

---

## 11. INSTRUCCIÓN INICIAL

Confirma que entendiste el contexto en máximo 10 líneas, lista cualquier ambigüedad que requiera mi decisión (máximo 3 preguntas) y, sin esperar más, **comienza la Fase 0**.
