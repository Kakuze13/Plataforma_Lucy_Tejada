import { Router, type Response } from "express";
import { z } from "zod";
import type { DashboardService } from "./dashboard-service.js";

const filtersSchema = z.object({
  programId: z.string().trim().min(1).max(100).optional(),
  groupId: z.string().trim().min(1).max(100).optional(),
  educatorId: z.string().trim().min(1).max(100).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional()
});

export function createDashboardRouter(dashboardService: DashboardService): Router {
  const router = Router();

  router.get("/catalog", (_request, response) => {
    try {
      response.status(200).json(dashboardService.getCatalog());
    } catch (error) {
      reportUnavailable("catálogos", error, response);
    }
  });

  router.get("/overview", (request, response) => {
    const parsed = filtersSchema.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json({ error: "Revisa los filtros del dashboard." });
      return;
    }
    const { from, to } = parsed.data;
    if (from !== undefined && to !== undefined && from > to) {
      response.status(400).json({ error: "La fecha inicial debe ser anterior o igual a la fecha final." });
      return;
    }
    try {
      response.status(200).json(dashboardService.getOverview(parsed.data));
    } catch (error) {
      reportUnavailable("indicadores", error, response);
    }
  });

  return router;
}

function reportUnavailable(
  resource: "catálogos" | "indicadores",
  error: unknown,
  response: Response
): void {
  console.error(
    `No fue posible consultar los ${resource} del dashboard.`,
    error instanceof Error ? error.message : "Error desconocido."
  );
  response.status(503).json({
    error: "Los indicadores no están disponibles en este momento. Inténtalo de nuevo más tarde."
  });
}
