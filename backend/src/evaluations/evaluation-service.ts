import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { EvaluationEntity } from "../database/entities.js";
import {
  EnrollmentRepository,
  EvaluationLevelRepository,
  EvaluationRepository,
  GroupRepository,
  IndicatorRepository
} from "../repositories/entities-repositories.js";
import { EvaluationError } from "./evaluation-errors.js";

const evaluationInputSchema = z.object({
  enrollmentId: z.string().trim().min(1).max(100),
  indicatorId: z.string().trim().min(1).max(100),
  levelId: z.string().trim().min(1).max(100),
  comment: z.string().trim().max(1_000)
});

export interface EvaluationInput {
  enrollmentId: string;
  indicatorId: string;
  levelId: string;
  comment: string;
}

export class EvaluationService {
  constructor(
    private readonly groups: GroupRepository,
    private readonly enrollments: EnrollmentRepository,
    private readonly indicators: IndicatorRepository,
    private readonly levels: EvaluationLevelRepository,
    private readonly evaluations: EvaluationRepository,
    private readonly now: () => string = () => new Date().toISOString(),
    private readonly createId: () => string = randomUUID
  ) {}

  getCatalog(groupId: string) {
    const group = this.requireGroup(groupId);
    return {
      indicators: this.indicators.findForProgram(group.programId),
      levels: this.levels.findOrdered()
    };
  }

  listForGroup(groupId: string) {
    this.requireGroup(groupId);
    return this.evaluations.findByGroup(groupId);
  }

  recordEvaluation(groupId: string, input: EvaluationInput): EvaluationEntity {
    const parsed = evaluationInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new EvaluationError("Revisa los datos de la evaluación.", 400);
    }
    const group = this.requireGroup(groupId);
    const enrollment = this.enrollments.findById(parsed.data.enrollmentId);
    if (enrollment === undefined) {
      throw new EvaluationError("No se encontró la matrícula solicitada.", 404);
    }
    if (enrollment.groupId !== groupId || enrollment.status !== "ACTIVA") {
      throw new EvaluationError("La matrícula no pertenece a un estudiante activo de este grupo.", 409);
    }
    const indicator = this.indicators.findById(parsed.data.indicatorId);
    if (indicator === undefined) {
      throw new EvaluationError("No se encontró el indicador solicitado.", 404);
    }
    if (indicator.programId !== null && indicator.programId !== group.programId) {
      throw new EvaluationError("El indicador no corresponde al programa de este grupo.", 409);
    }
    if (this.levels.findById(parsed.data.levelId) === undefined) {
      throw new EvaluationError("No se encontró el nivel de evaluación solicitado.", 404);
    }

    const evaluation: EvaluationEntity = {
      id: this.createId(),
      enrollmentId: enrollment.id,
      indicatorId: indicator.id,
      levelId: parsed.data.levelId,
      comment: parsed.data.comment,
      educatorId: group.educatorId,
      createdAt: this.now()
    };
    return this.evaluations.saveForEnrollmentAndIndicator(evaluation);
  }

  private requireGroup(groupId: string) {
    const group = this.groups.findById(groupId);
    if (group === undefined) {
      throw new EvaluationError("No se encontró el grupo solicitado.", 404);
    }
    return group;
  }
}
