# Plataforma de Gestión del Centro Cultural Lucy Tejada

MVP para centralizar la gestión académica y administrativa del Centro Cultural Lucy Tejada, en Pereira, Colombia. La implementación avanza por fases según [Prompt_Maestro_Plataforma_Lucy_Tejada.md](./Prompt_Maestro_Plataforma_Lucy_Tejada.md).

## Requisitos

- Node.js 20 o superior
- npm 10 o superior

## Inicio rápido

```powershell
npm install
Copy-Item .env.example .env
# Reemplaza JWT_SECRET en .env por un valor aleatorio propio de al menos 32 caracteres.
npm run seed
npm run dev
```

La aplicación web estará en `http://localhost:5173` y la API en `http://localhost:3001`. Verifica la API en `http://localhost:3001/health`, que debe responder `{"status":"ok"}`.

## Comandos

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Inicia frontend y backend en modo desarrollo. |
| `npm run build` | Compila los espacios de trabajo. |
| `npm run lint` | Ejecuta ESLint. |
| `npm test` | Ejecuta las pruebas disponibles. |
| `npm run seed` | Carga los datos de demostración; se habilita en la Fase 1. |

## Estado

Fases 6 y 7 completadas: el portal del estudiante consulta de manera privada matrícula, horario, educador, porcentaje de asistencia y evaluaciones, y permite editar sus datos de contacto. El panel administrativo permite filtrar y paginar listados por programa, grupo, barrio, ciudad y género, con exportación del mismo conjunto filtrado a CSV, Excel y PDF.

Fase 8 completada: el dashboard administrativo presenta indicadores de matrícula y asistencia, barras por programa y grupo, distribución de estudiantes por género, promedios por educador y una tendencia mensual. Los cálculos agregados se realizan en SQL y se pueden filtrar por programa, grupo, educador y fechas. La semilla crea 7 programas, 15 grupos, 8 educadores, 120 estudiantes, 390 sesiones, 3.120 registros de asistencia y 240 evaluaciones.

Fase 9 completada: se añadieron vistas geográficas por barrio y ciudad, evaluaciones por nivel e indicador, ocupación de programas y grupos, y comparación de deserción entre períodos consecutivos de igual duración. El umbral de asistencia y las sesiones mínimas se configuran con `DROPOUT_THRESHOLD_PERCENT` (50 por defecto) y `DROPOUT_MIN_SESSIONS` (4 por defecto). Los retiros se registran con fecha para contarlos en el período correcto.

Fase 10 completada: se añadieron el aviso de privacidad y los términos de uso, enlazados desde el pie de todas las pantallas y desde el consentimiento de matrícula. La interfaz incluye enlace para saltar al contenido, foco de teclado visible, estados anunciados para tecnologías de asistencia y respeta la preferencia de movimiento reducido. La API ofrece `GET /health`; el diseño busca cumplir WCAG 2.1 AA, pero requiere una comprobación manual con tecnologías de asistencia.

El aviso de privacidad es una base informativa: antes de usar datos reales, la institución debe confirmar y publicar la razón social responsable, el canal oficial de contacto y el procedimiento para consultas y reclamos; también debe validar el texto con su asesoría jurídica.

El personal administrativo puede registrar estudiantes desde **Registrar matrícula** y generar listados filtrados desde **Listado de estudiantes**. Las descargas contienen todos los registros que coinciden con los filtros y no solo la página visible; se limita cada exportación a 10.000 registros. En desarrollo, la **Bandeja de correos** muestra el contenido de credenciales temporales y solo está disponible para cuentas administrativas; contiene información sensible y no se expone en producción. Las credenciales generadas obligan a cambiar la clave en el primer ingreso. Los educadores usan **Mis grupos** para abrir sesiones, tomar o corregir asistencia y registrar evaluaciones. Los estudiantes consultan su información desde **Mi progreso académico**; la API deriva el perfil de la sesión autenticada y no acepta identificadores de otros estudiantes para estas operaciones.

### Cuentas temporales de demostración

| Perfil | Usuario | Clave temporal |
| --- | --- | --- |
| Administrativo | `admin.demo` | `LucyAdminDemo2026!` |
| Educador | `educador.demo.01` | `LucyEducatorDemo2026!` |
| Estudiante | `estudiante.demo.001` | `LucyStudentDemo2026!` |

Estas claves públicas son únicamente para la demostración local, obligan a establecer una clave nueva al primer ingreso y no deben reutilizarse en producción. Ejecutar `npm run seed` restablece estas claves temporales.

Consulta los [supuestos actuales](./docs/SUPUESTOS.md) y las [tácticas pendientes](./docs/TACTICAS_PENDIENTES.md).
