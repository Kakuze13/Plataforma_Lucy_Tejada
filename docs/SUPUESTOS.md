# Supuestos

## Fase 0

- Se usa el stack predeterminado del documento rector: React, Vite, TypeScript y Tailwind CSS para la SPA; Node.js, Express y TypeScript para la API.
- El monorepo usa npm workspaces. La SPA se sirve en `http://localhost:5173` y la API en `http://localhost:3001` durante el desarrollo.
- La configuración local se lee desde `.env`; `.env.example` documenta los valores iniciales y no contiene secretos válidos.
- Se usa SQLite local mediante `better-sqlite3`; la ruta de la base se configura en `.env`.
- El formulario público de preinscripción no se habilita en esta fase; la matrícula administrativa sigue siendo el flujo previsto.
- La carga de datos semilla se habilita junto con el esquema en la Fase 1.

## Fase 1

- Se usa `better-sqlite3` con una conexión local por proceso. SQLite no ofrece un pool de conexiones equivalente al de un servidor cliente; `ConnectionPoolConfig` centraliza la ruta y el tiempo de espera/bloqueo, sin simular un pool.
- Los datos semilla representan información ficticia. Los correos usan el dominio reservado `example.test` y los documentos tienen prefijo `DEMO`. Las tres cuentas de demostración tienen claves temporales que fuerzan el cambio; las demás cuentas de muestra no tienen clave configurada.
- Las clases se generan para septiembre, octubre y noviembre de 2026 como un conjunto estable y repetible para demostraciones.

## Fase 2

- Solo se provisionan credenciales temporales para una cuenta por rol; las otras cuentas semilla se mantienen sin hash de contraseña hasta que se matriculen o configuren en una fase posterior.
- Las claves incluidas en la documentación son exclusivas para la demostración local y deben cambiarse en el primer ingreso. No deben reutilizarse en producción.
- Los tokens de acceso se mantienen en memoria en la SPA; al recargar la página, el usuario debe iniciar sesión nuevamente.

## Fase 3

- La consulta administrativa de auditoría filtra por tipo de evento, entidad, usuario y rango de fechas, con páginas de 20 registros.
- La cola de auditoría reside en memoria del proceso; si la base de datos falla, los eventos permanecen en cola y se reintentan cada segundo. Un cierre inesperado del proceso puede perder eventos que aún no se hayan persistido.

## Fase 5

- La asistencia se registra de forma explícita al guardar: cada estudiante activo del grupo queda presente salvo que se envíe como excepción ausente o excusado. Las correcciones reemplazan el estado de toda la lista de esa sesión.
- El porcentaje de asistencia se calcula como presentes / (presentes + ausentes); las sesiones excusadas no forman parte del denominador. Si no existen sesiones contabilizables, el porcentaje es 0%.
- Los educadores solo consultan y modifican grupos activos que tengan asignados; los indicadores se limitan al programa de su grupo y los niveles provienen del catálogo común.

## Fase 6

- El portal obtiene al estudiante exclusivamente desde el identificador de usuario autenticado; no recibe identificadores de estudiante en las rutas de consulta o edición.
- La consulta muestra todas las matrículas activas de la cuenta para admitir más de un grupo. Si no existen matrículas activas, conserva el perfil y muestra un estado vacío.
- Al cambiar el correo de contacto, se actualizan de forma atómica el correo del perfil y el de la cuenta de inicio de sesión; un correo ya usado por otra cuenta devuelve conflicto y no modifica ninguno de los dos registros.

## Fase 7

- Los listados se generan por matrícula, por lo que un estudiante con más de una matrícula aparece una vez por cada grupo correspondiente.
- La vista previa usa páginas fijas de 20 filas; cada exportación incluye todos los registros coincidentes, hasta 10.000. Si se excede el límite, la API solicita reducir los filtros.
- Los tres formatos reciben el mismo resultado de la consulta SQL. CSV escapa celdas y neutraliza prefijos que podrían interpretarse como fórmulas en hojas de cálculo.

## Fase 8

- Los indicadores de matrícula cuentan matrículas activas en programas y grupos activos; la distribución por género cuenta estudiantes únicos para no duplicar a quien tenga más de una matrícula.
- El filtro de fechas aplica `enrolled_at` a matrícula y la fecha de clase a asistencia. El promedio de asistencia es presentes / (presentes + ausentes); las excusas se muestran aparte y se excluyen del denominador.
- Los indicadores se agregan en SQL y solo son accesibles a cuentas administrativas. Un fallo del dashboard devuelve un mensaje temporal de indisponibilidad sin detener las demás rutas de la plataforma.

## Fase 9

- Los indicadores geográficos cuentan estudiantes únicos con matrícula activa; las evaluaciones se agrupan por nivel e indicador, usando `created_at` para el filtro de fechas. La ocupación de programas usa matrículas activas frente a la capacidad actual de grupos activos.
- La deserción estimada usa períodos inclusivos del mismo número de días; el período anterior termina el día antes del actual. Solo entran estudiantes con alguna matrícula activa durante cada período. Con menos de `DROPOUT_MIN_SESSIONS` sesiones registradas, el caso es insuficiente; las excusas no cuentan como presentes ni ausentes. Un retiro fechado dentro del período es confirmado y evaluable aunque no alcance el mínimo.
- La tasa es ciclos de matrícula con deserción / ciclos de matrícula evaluables. Cada matrícula se evalúa por separado, incluso si un estudiante pertenece a más de un grupo. La asistencia bajo el umbral debe ser estrictamente menor; el valor inicial es 50% y puede ajustarse con `DROPOUT_THRESHOLD_PERCENT`.
- `enrollment_periods` conserva los ciclos de matrícula y retiro. Las matrículas retiradas anteriores a esta migración no tienen fecha de retiro fiable y no se atribuyen a un período histórico.

## Fase 10

- El aviso y los términos son accesibles desde el pie global; la matrícula enlaza ambos documentos y exige confirmar que se obtuvo autorización previa. Para menores, la administración debe confirmar la autorización de su acudiente.
- El aviso es una base informativa y no reemplaza la política institucional completa. La entidad debe confirmar razón social, domicilio/canal oficial, procedimiento de consultas y reclamos, plazos de conservación y medidas aplicables antes de introducir datos reales.
- Los colores de texto y controles se ajustan para contraste, hay foco visible y enlace para saltar al contenido, los estados asíncronos se anuncian y se respeta `prefers-reduced-motion`. La meta es WCAG 2.1 AA; la validación con lector de pantalla y revisión jurídica requieren comprobación institucional.
- `GET /health` comprueba la conexión SQLite con una consulta simple y responde `{"status":"ok"}` cuando está disponible.
