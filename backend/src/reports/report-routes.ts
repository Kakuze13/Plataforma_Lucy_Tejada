import { Router } from "express";
import { z } from "zod";
import type { ReportService } from "./report-service.js";

const filtersSchema = z.object({
  programId: z.string().trim().min(1).max(100).optional(),
  groupId: z.string().trim().min(1).max(100).optional(),
  neighborhood: z.string().trim().min(1).max(100).optional(),
  cityOfOrigin: z.string().trim().min(1).max(100).optional(),
  gender: z.string().trim().min(1).max(50).optional()
});

const previewQuerySchema = filtersSchema.extend({
  page: z.coerce.number().int().min(1).max(100_000).default(1)
});

function parseFilters(query: unknown) {
  const parsed = filtersSchema.safeParse(query);
  return parsed.success ? parsed.data : undefined;
}

export function createReportRouter(reportService: ReportService): Router {
  const router = Router();

  router.get("/catalog", (request, response) => {
    const parsed = z.object({
      programId: z.string().trim().min(1).max(100).optional()
    }).safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json({ error: "El programa seleccionado no es válido." });
      return;
    }
    response.status(200).json(reportService.getCatalog(parsed.data.programId));
  });

  router.get("/preview", (request, response) => {
    const parsed = previewQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json({ error: "Revisa los filtros y el número de página." });
      return;
    }
    const { page, ...filters } = parsed.data;
    response.status(200).json(reportService.preview(filters, page));
  });

  router.get("/export/:format", async (request, response, next) => {
    const filters = parseFilters(request.query);
    if (filters === undefined) {
      response.status(400).json({ error: "Revisa los filtros del reporte." });
      return;
    }
    try {
      const report = await reportService.export(filters, request.params.format);
      response.setHeader("Content-Type", report.contentType);
      response.setHeader("Content-Disposition", `attachment; filename="${report.fileName}"`);
      response.setHeader("Cache-Control", "no-store");
      response.status(200).send(report.buffer);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
