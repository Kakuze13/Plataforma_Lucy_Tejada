import { z } from "zod";
import type { AuditLogEntity } from "../database/entities.js";

const eventTypes = ["LOGIN_SUCCESS", "LOGIN_FAILED", "PASSWORD_CHANGED", "DATA_CHANGE"] as const;
const filterSchema = z.object({
  eventType: z.enum(eventTypes).optional(),
  entity: z.string().trim().min(1).max(100).optional(),
  userId: z.string().trim().min(1).max(100).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1)
});

export interface AuditPage {
  items: AuditLogEntity[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AuditReader {
  list(filters: unknown): AuditPage;
}

export interface AuditQueryRepository {
  findFiltered(filters: {
    eventType?: string;
    entity?: string;
    userId?: string;
    from?: string;
    to?: string;
    page: number;
    pageSize: number;
  }): { items: AuditLogEntity[]; total: number };
}

export class AuditFilterError extends Error {
  readonly statusCode = 400;

  constructor() {
    super("Los filtros de auditoría no son válidos.");
    this.name = "AuditFilterError";
  }
}

export class AuditQueryService implements AuditReader {
  static readonly pageSize = 20;

  constructor(private readonly repository: AuditQueryRepository) {}

  list(filters: unknown): AuditPage {
    const parsed = filterSchema.safeParse(filters);
    if (!parsed.success || (parsed.data.from !== undefined &&
      parsed.data.to !== undefined && parsed.data.from > parsed.data.to)) {
      throw new AuditFilterError();
    }

    const result = this.repository.findFiltered({
      eventType: parsed.data.eventType,
      entity: parsed.data.entity,
      userId: parsed.data.userId,
      from: parsed.data.from === undefined ? undefined : `${parsed.data.from}T00:00:00.000Z`,
      to: parsed.data.to === undefined ? undefined : `${parsed.data.to}T23:59:59.999Z`,
      page: parsed.data.page,
      pageSize: AuditQueryService.pageSize
    });
    return {
      ...result,
      page: parsed.data.page,
      pageSize: AuditQueryService.pageSize
    };
  }
}
