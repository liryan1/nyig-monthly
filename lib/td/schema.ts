import { z } from "zod";

export const standingsFormSchema = z
  .object({
    eventId: z.string().optional(),
    combined: z.boolean(),
    tournamentUrl: z.string().optional(),
    youthUrl: z.string().optional(),
    adultUrl: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.combined) {
      if (!data.tournamentUrl?.trim()) {
        ctx.addIssue({
          code: "custom",
          path: ["tournamentUrl"],
          message: "Tournament ID or URL is required.",
        });
      }
    } else {
      if (!data.youthUrl?.trim()) {
        ctx.addIssue({
          code: "custom",
          path: ["youthUrl"],
          message: "Youth tournament ID or URL is required.",
        });
      }
      if (!data.adultUrl?.trim()) {
        ctx.addIssue({
          code: "custom",
          path: ["adultUrl"],
          message: "Adult tournament ID or URL is required.",
        });
      }
    }
  });

export type StandingsForm = z.infer<typeof standingsFormSchema>;
