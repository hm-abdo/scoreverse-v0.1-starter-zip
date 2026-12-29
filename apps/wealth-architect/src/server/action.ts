import "server-only";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { requireUser, type User } from "./auth";

export type ActionState = { ok: boolean; message: string } | null;
export type FormAction = (state: ActionState, form: FormData) => Promise<ActionState>;

/** An error whose message is safe and useful to show to the user. */
export class UserError extends Error {}

/** Wraps a server action: checks the session, validates the form, refreshes the pages, reports the result. */
export function action<S extends z.ZodType>(schema: S, run: (input: z.infer<S>, user: User) => Promise<string>): FormAction {
  return async (_state, form) => {
    const user = await requireUser();
    const parsed = schema.safeParse(Object.fromEntries([...form].filter(([key]) => !key.startsWith("$ACTION"))));
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return { ok: false, message: issue ? issue.message : "Check the form and try again." };
    }
    try {
      const message = await run(parsed.data, user);
      revalidatePath("/", "layout");
      return { ok: true, message };
    } catch (error) {
      unstable_rethrow(error);
      if (error instanceof UserError) return { ok: false, message: error.message };
      console.error(error);
      return { ok: false, message: "Not saved: the server hit an unexpected error. Try again." };
    }
  };
}

/* Reusable field rules. HTML forms send empty strings, so optional fields treat "" as missing. */
const blankToNull = (v: unknown) => (v === "" || v === undefined ? null : v);
export const f = {
  id: z.uuid("Unknown item."),
  optionalId: z.preprocess(blankToNull, z.uuid("Unknown item.").nullable()),
  text: (label: string, max = 200) => z.string({ error: `${label} is required.` }).trim().min(1, `${label} is required.`).max(max, `${label} is too long (${max} characters at most).`),
  optionalText: (label: string, max = 10_000) => z.string().trim().max(max, `${label} is too long (${max} characters at most).`).default(""),
  date: (label = "Date") => z.iso.date(`${label} is required.`),
  optionalDate: z.preprocess(blankToNull, z.iso.date("Enter a valid date.").nullable()),
  number: (label: string, min = 0, max = 1e15) =>
    z.preprocess((v) => (v === "" ? undefined : v), z.coerce.number(`${label} must be a number.`).min(min, `${label} must be at least ${min}.`).max(max, `${label} is too large.`)
      .refine((v) => Number.isFinite(v), `${label} must be a number.`)),
  positive: (label: string, max = 1e15) =>
    z.preprocess((v) => (v === "" ? undefined : v), z.coerce.number(`${label} must be a number.`).positive(`${label} must be more than zero.`).max(max, `${label} is too large.`)),
  optionalNumber: (label: string, min = -1e15, max = 1e15) =>
    z.preprocess(blankToNull, z.union([z.null(), z.coerce.number(`${label} must be a number.`).min(min, `${label} is too small.`).max(max, `${label} is too large.`)], { error: `${label} must be a valid number.` })),
};

/** Rows sent by the CSV importer as one JSON field. */
export const jsonRows = <T extends z.ZodType>(row: T) =>
  z.string().transform((text, ctx) => {
    try { return JSON.parse(text) as unknown; } catch { ctx.addIssue("The file could not be read."); return z.NEVER; }
  }).pipe(z.array(row).min(1, "There is nothing to import.").max(5000, "Import at most 5,000 rows at a time."));
