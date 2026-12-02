import { Router } from "express";
import type { OutboxEmailEntity } from "../database/entities.js";

export interface OutboxReader {
  findRecent(limit?: number): OutboxEmailEntity[];
}

export function createNotificationRouter(outbox: OutboxReader): Router {
  const router = Router();

  router.get("/", (_request, response) => {
    response.status(200).json({ items: outbox.findRecent() });
  });

  return router;
}
