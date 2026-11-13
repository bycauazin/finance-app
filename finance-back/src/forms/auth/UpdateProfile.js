import { z } from "zod";
import { BaseForm } from "../BaseForm.js";

const pct = z.number().int().min(0, { error: "De 0 a 100%." }).max(100, { error: "De 0 a 100%." });

/** Name, the "first steps" guide state, and/or the budget goals. */
export default class UpdateProfile extends BaseForm {
  static get schemas() {
    return {
      body: z
        .object({
          name: z.string().trim().min(1, { error: "Informe seu nome." }).max(80).optional(),
          onboardingCompleted: z.boolean().optional(),
          budget: z
            .object({
              needsPct: pct,
              wantsPct: pct,
              savingsPct: pct,
              reserveGoalMonths: z.number().int().min(1, { error: "De 1 a 24 meses." }).max(24, { error: "De 1 a 24 meses." }),
            })
            .refine((b) => b.needsPct + b.wantsPct + b.savingsPct === 100, { path: ["savingsPct"], error: "Os três precisam somar 100%." })
            .optional(),
        })
        .refine((d) => Object.keys(d).length > 0, { error: "Nada para atualizar." }),
    };
  }
}
