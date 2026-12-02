import { Router } from "express";

export interface EnrollmentGroupReader {
  findActiveForEnrollment(limit?: number): Array<{
    id: string;
    groupName: string;
    programName: string;
    availableSeats: number;
  }>;
}

export function createGroupRouter(groups: EnrollmentGroupReader): Router {
  const router = Router();

  router.get("/", (_request, response) => {
    response.status(200).json({ items: groups.findActiveForEnrollment() });
  });

  return router;
}
