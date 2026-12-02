import { createDatabase } from "./database/connection-pool-config.js";
import { createApp } from "./app.js";
import { createAuthDependencies } from "./auth/auth-config.js";
import { AuditEventQueue } from "./audit/audit-event-queue.js";
import { AuditService } from "./audit/audit-service.js";
import { AuditWorker } from "./audit/audit-worker.js";
import { AuditQueryService } from "./audit/audit-query-service.js";
import { AuditLogRepository } from "./repositories/entities-repositories.js";

const port = Number(process.env.PORT ?? 3001);
const database = createDatabase();
const { authService, tokenProvider } = createAuthDependencies(database);
const auditQueue = new AuditEventQueue();
const auditRepository = new AuditLogRepository(database);
const auditWorker = new AuditWorker(auditQueue, auditRepository);
const auditService = new AuditService(auditQueue, auditWorker);
const auditQueryService = new AuditQueryService(auditRepository);
auditWorker.start();
const app = createApp(database, authService, tokenProvider, auditService, auditQueryService);

app.listen(port, () => {
  console.log(`API disponible en http://localhost:${port}`);
});
