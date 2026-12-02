# Tácticas pendientes

Este MVP se ejecuta en local. Las siguientes capacidades están fuera del alcance acordado y no deben considerarse implementadas:

| Táctica o capacidad | Estado | Motivo |
| --- | --- | --- |
| Despliegue en nube, balanceadores y CI/CD | Pendiente | El MVP se ejecuta localmente con un solo comando; no se implementa infraestructura real. |
| Réplicas de instancias y microservicios | Pendiente | Se conserva un backend monolítico modular para reducir complejidad operativa. |
| MFA | Pendiente | Está explícitamente fuera del alcance del MVP. |
| Copias de seguridad automáticas | Pendiente | Está explícitamente fuera del alcance del MVP. |
| Recordatorios diarios programados (`ReminderScheduler`) | Pendiente | Corresponde a una fase posterior al MVP. |
| HTTPS/TLS en producción | Pendiente | Se documentará como requisito de producción; el entorno local no configura TLS. |
| Persistencia durable de eventos de auditoría pendientes | Pendiente | La cola en memoria conserva eventos ante fallas de escritura mientras el proceso siga activo, pero puede perderlos si el proceso se cierra inesperadamente. |
| Proveedor SMTP en producción | Pendiente | El MVP usa el adaptador simulado; `SmtpMailSender` está disponible para conectar un transporte configurado antes del despliegue. |

La cola de notificaciones se reconstruye desde los mensajes pendientes del outbox al iniciar el proceso. Los correos simulados se guardan en la base de datos para permitir su consulta en desarrollo; el endpoint y la interfaz de la bandeja se deshabilitan en producción. Este archivo se actualizará al cerrar el alcance y las tácticas en la Fase 11.
