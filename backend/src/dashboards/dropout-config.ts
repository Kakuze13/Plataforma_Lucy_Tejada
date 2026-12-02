import { z } from "zod";

const configSchema = z.object({
  DROPOUT_THRESHOLD_PERCENT: z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.number().int().min(0).max(100))
    .optional()
    .transform((value) => value ?? 50),
  DROPOUT_MIN_SESSIONS: z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(1_000))
    .optional()
    .transform((value) => value ?? 4)
});

export interface DropoutConfig {
  thresholdPercent: number;
  minimumSessions: number;
}

export function getDropoutConfig(environment: NodeJS.ProcessEnv = process.env): DropoutConfig {
  const parsed = configSchema.parse(environment);
  return {
    thresholdPercent: parsed.DROPOUT_THRESHOLD_PERCENT,
    minimumSessions: parsed.DROPOUT_MIN_SESSIONS
  };
}
