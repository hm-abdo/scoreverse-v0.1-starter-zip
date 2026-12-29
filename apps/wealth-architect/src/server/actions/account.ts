"use server";
import { and, count, eq, gt, lt, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { DEFAULT_ALLOCATION, PILLAR_IDS } from "@/content";
import { getDb } from "@/db";
import { goals, loginAttempts, sessions, settings, users } from "@/db/schema";
import { action, f, UserError, type ActionState } from "../action";
import { createSession, destroySession, hashPassword, signupsOpen, verifyPassword } from "../auth";

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.").max(200));
const newPassword = z.string().min(10, "Use at least 10 characters for the password.").max(200, "The password is too long.");
const fail = (message: string): ActionState => ({ ok: false, message });

export async function signUp(_: ActionState, form: FormData): Promise<ActionState> {
  if (!(await signupsOpen())) return fail("Sign-ups are closed on this installation.");
  const input = z.object({ name: f.text("Name", 80), email, password: newPassword }).safeParse(Object.fromEntries(form));
  if (!input.success) return fail(input.error.issues[0]!.message);
  const db = await getDb();
  const passwordHash = await hashPassword(input.data.password);
  const user = await db.transaction(async (tx) => {
    // Two people opening a new installation at once must not both become its first user.
    await tx.execute(sql`lock table ${users} in share row exclusive mode`);
    const [first] = await tx.select({ id: users.id }).from(users).limit(1);
    if (first && process.env.ALLOW_SIGNUPS !== "true") return null;
    const [row] = await tx.insert(users).values({ name: input.data.name, email: input.data.email, passwordHash }).onConflictDoNothing().returning({ id: users.id });
    if (row) await tx.insert(settings).values({ userId: row.id, allocation: DEFAULT_ALLOCATION });
    return row ?? null;
  });
  if (!user) return fail("This account could not be created. If you already have one, sign in.");
  await createSession(user.id);
  redirect("/");
}

// Compared against when the email is unknown, so both cases take the same time.
const DUMMY = "AAAAAAAAAAAAAAAAAAAAAA==:" + "A".repeat(86) + "==";

export async function signIn(_: ActionState, form: FormData): Promise<ActionState> {
  const input = z.object({ email, password: z.string().min(1).max(200) }).safeParse(Object.fromEntries(form));
  if (!input.success) return fail("Enter your email address and password.");
  const db = await getDb();
  const windowStart = new Date(Date.now() - 15 * 60_000);
  await db.delete(loginAttempts).where(lt(loginAttempts.at, windowStart));
  const [recent] = await db.select({ n: count() }).from(loginAttempts).where(and(eq(loginAttempts.email, input.data.email), gt(loginAttempts.at, windowStart)));
  if (recent!.n >= 8) return fail("Too many attempts. Wait 15 minutes, then try again.");
  await db.insert(loginAttempts).values({ email: input.data.email });
  const [user] = await db.select().from(users).where(eq(users.email, input.data.email));
  const valid = await verifyPassword(input.data.password, user?.passwordHash ?? DUMMY);
  if (!user || !valid) return fail("The email address or password is not correct.");
  await db.delete(loginAttempts).where(eq(loginAttempts.email, input.data.email));
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  await createSession(user.id);
  redirect("/");
}

export async function signOut() {
  await destroySession();
  redirect("/login");
}

export const changePassword = action(z.object({ current: z.string().min(1, "Enter your current password."), password: newPassword }), async (input, user) => {
  const db = await getDb();
  const [row] = await db.select().from(users).where(eq(users.id, user.id));
  if (!row || !(await verifyPassword(input.current, row.passwordHash))) throw new UserError("The current password is not correct.");
  await db.update(users).set({ passwordHash: await hashPassword(input.password) }).where(eq(users.id, user.id));
  // Signs out every device, then signs this one back in.
  await db.delete(sessions).where(eq(sessions.userId, user.id));
  await createSession(user.id);
  return "Password changed. Other devices have been signed out.";
});

const share = f.number("Each share", 0, 100).pipe(z.number().int("Use whole percentages."));
export const saveAllocation = action(
  z.object({ ai: share, sales: share, business: share, bvc: share, crypto: share, weeklyHours: f.positive("Weekly hours", 100) })
    .refine((v) => PILLAR_IDS.reduce((sum, id) => sum + v[id], 0) === 100, "The five shares must add up to 100%."),
  async ({ weeklyHours, ...allocation }, user) => {
    await (await getDb()).update(settings).set({ allocation, weeklyHours }).where(eq(settings.userId, user.id));
    return "Learning plan saved.";
  },
);

export const saveFinanceSettings = action(
  z.object({ currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Use a three-letter currency code, such as MAD."), fiMonthlySpending: f.number("Monthly spending"), withdrawalRate: f.positive("Withdrawal rate", 20) }),
  async (input, user) => {
    await (await getDb()).update(settings).set(input).where(eq(settings.userId, user.id));
    return "Financial settings saved.";
  },
);

const goalFields = z.object({ id: f.optionalId, title: f.text("Goal"), metric: z.enum(["net_worth", "business_revenue_month", "invested_assets", "manual"]), target: f.positive("Target"), current: f.number("Current value").default(0), deadline: f.optionalDate });
export const saveGoal = action(goalFields, async ({ id, ...values }, user) => {
  const db = await getDb();
  if (id) await db.update(goals).set(values).where(and(eq(goals.id, id), eq(goals.userId, user.id)));
  else await db.insert(goals).values({ ...values, userId: user.id });
  return "Goal saved.";
});
export const deleteGoal = action(z.object({ id: f.id }), async ({ id }, user) => {
  await (await getDb()).delete(goals).where(and(eq(goals.id, id), eq(goals.userId, user.id)));
  return "Goal deleted.";
});
