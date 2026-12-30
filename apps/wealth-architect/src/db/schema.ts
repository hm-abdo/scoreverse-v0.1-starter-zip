import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { boolean, customType, date, index, integer, jsonb, numeric, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { Graph, StepLog } from "../lib/automation";

const bytea = customType<{ data: Buffer; driverData: Uint8Array }>({
  dataType: () => "bytea",
  fromDriver: (v) => Buffer.from(v),
  toDriver: (v) => v,
});

const id = () => uuid("id").primaryKey().defaultRandom();
const userId = () => uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" });
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const money = (name: string) => numeric(name, { precision: 20, scale: 2, mode: "number" });
const precise = (name: string) => numeric(name, { precision: 30, scale: 10, mode: "number" });
const day = (name: string) => date(name, { mode: "string" });

/* ── Accounts ─────────────────────────────────────────────── */
/**
 * Row-level security is on, without policies, for every table. The app connects as the owner of the tables, which is not
 * affected. On Supabase it stops the public "anon" key from reading these tables through the automatic API.
 */
const table = ((...args: Parameters<typeof pgTable>) => pgTable(...args).enableRLS()) as unknown as typeof pgTable;

export const users = table("users", {
  id: id(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: createdAt(),
});

export const sessions = table("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: userId(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const loginAttempts = table("login_attempts", {
  id: id(),
  email: text("email").notNull(),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("login_attempts_email").on(t.email, t.at)]);

export const settings = table("settings", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  allocation: jsonb("allocation").$type<Record<string, number>>().notNull(),
  weeklyHours: numeric("weekly_hours", { precision: 5, scale: 1, mode: "number" }).notNull().default(10),
  currency: text("currency").notNull().default("MAD"),
  fiMonthlySpending: money("fi_monthly_spending").notNull().default(0),
  withdrawalRate: numeric("withdrawal_rate", { precision: 5, scale: 2, mode: "number" }).notNull().default(3.5),
});

/* ── Learning ─────────────────────────────────────────────── */
export const lessonProgress = table("lesson_progress", {
  userId: userId(),
  lessonId: text("lesson_id").notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  exercise: text("exercise").notNull().default(""),
  notes: text("notes").notNull().default(""),
}, (t) => [primaryKey({ columns: [t.userId, t.lessonId] })]);

export const quizAttempts = table("quiz_attempts", {
  id: id(),
  userId: userId(),
  moduleId: text("module_id").notNull(),
  score: integer("score").notNull(),
  total: integer("total").notNull(),
  answers: jsonb("answers").$type<number[]>().notNull(),
  createdAt: createdAt(),
}, (t) => [index("quiz_user").on(t.userId, t.moduleId)]);

export const studySessions = table("study_sessions", {
  id: id(),
  userId: userId(),
  pillar: text("pillar").notNull(),
  minutes: integer("minutes").notNull(),
  date: day("date").notNull(),
  note: text("note").notNull().default(""),
}, (t) => [index("study_user_date").on(t.userId, t.date)]);

export const certificates = table("certificates", {
  id: id(),
  userId: userId(),
  pillar: text("pillar").notNull(),
  issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
  averageScore: integer("average_score").notNull(),
}, (t) => [uniqueIndex("certificate_once").on(t.userId, t.pillar)]);

/** Roadmap milestones that have been reached. Their text lives in src/content/roadmap.ts. */
export const milestones = table("milestones", {
  userId: userId(),
  milestoneId: text("milestone_id").notNull(),
  reachedOn: day("reached_on").notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.milestoneId] })]);

/* ── Projects and tasks ───────────────────────────────────── */
export const PROJECT_STATUSES = ["planned", "active", "paused", "completed", "abandoned"] as const;
export const projects = table("projects", {
  id: id(),
  userId: userId(),
  title: text("title").notNull(),
  pillar: text("pillar").notNull(),
  objective: text("objective").notNull(),
  status: text("status", { enum: PROJECT_STATUSES }).notNull().default("planned"),
  deadline: day("deadline"),
  hours: numeric("hours", { precision: 8, scale: 1, mode: "number" }).notNull().default(0),
  notes: text("notes").notNull().default(""),
  results: text("results").notNull().default(""),
  completedOn: day("completed_on"),
  createdAt: createdAt(),
}, (t) => [index("projects_user").on(t.userId)]);

export const tasks = table("tasks", {
  id: id(),
  userId: userId(),
  projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  /** Set for a monthly objective (first day of its month); empty for an ordinary task. */
  objectiveMonth: day("objective_month"),
  due: day("due"),
  doneOn: day("done_on"),
  createdAt: createdAt(),
}, (t) => [index("tasks_user").on(t.userId, t.due)]);

export const projectFiles = table("project_files", {
  id: id(),
  userId: userId(),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  mime: text("mime").notNull(),
  size: integer("size").notNull(),
  data: bytea("data").notNull(),
  createdAt: createdAt(),
});

/* ── Business lab ─────────────────────────────────────────── */
export const VENTURE_STAGES = ["idea", "validating", "launched", "scaling", "closed"] as const;
export const ventures = table("ventures", {
  id: id(),
  userId: userId(),
  name: text("name").notNull(),
  summary: text("summary").notNull().default(""),
  model: text("model").notNull(),
  stage: text("stage", { enum: VENTURE_STAGES }).notNull().default("idea"),
  createdAt: createdAt(),
}, (t) => [index("ventures_user").on(t.userId)]);

export const ventureDocs = table("venture_docs", {
  id: id(),
  userId: userId(),
  ventureId: uuid("venture_id").notNull().references(() => ventures.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  data: jsonb("data").$type<Record<string, string>>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("venture_docs_venture").on(t.ventureId, t.kind)]);

/* ── Money: real figures entered or imported by the user ──── */
export const TRANSACTION_KINDS = ["business_income", "other_income", "business_expense", "personal_expense", "savings", "investment"] as const;
export const transactions = table("transactions", {
  id: id(),
  userId: userId(),
  date: day("date").notNull(),
  kind: text("kind", { enum: TRANSACTION_KINDS }).notNull(),
  category: text("category").notNull().default(""),
  description: text("description").notNull().default(""),
  amount: money("amount").notNull(),
  source: text("source", { enum: ["manual", "csv"] }).notNull().default("manual"),
  ventureId: uuid("venture_id").references(() => ventures.id, { onDelete: "set null" }),
  projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [index("transactions_user_date").on(t.userId, t.date)]);

export const balanceItems = table("balance_items", {
  id: id(),
  userId: userId(),
  type: text("type", { enum: ["asset", "liability"] }).notNull(),
  category: text("category").notNull(),
  name: text("name").notNull(),
  value: money("value").notNull(),
  asOf: day("as_of").notNull(),
  source: text("source").notNull().default("Entered manually"),
}, (t) => [index("balance_user").on(t.userId)]);

export const netWorthHistory = table("net_worth_history", {
  userId: userId(),
  date: day("date").notNull(),
  assets: money("assets").notNull(),
  liabilities: money("liabilities").notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.date] })]);

export const monthlyTargets = table("monthly_targets", {
  userId: userId(),
  kind: text("kind", { enum: TRANSACTION_KINDS }).notNull(),
  amount: money("amount").notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.kind] })]);

export const GOAL_METRICS = ["net_worth", "business_revenue_month", "invested_assets", "manual"] as const;
export const goals = table("goals", {
  id: id(),
  userId: userId(),
  title: text("title").notNull(),
  metric: text("metric", { enum: GOAL_METRICS }).notNull(),
  target: money("target").notNull(),
  current: money("current").notNull().default(0),
  deadline: day("deadline"),
});

/* ── Investment centre: education and simulation only ─────── */
export const MARKETS = ["bvc", "crypto"] as const;
export const assets = table("assets", {
  id: id(),
  userId: userId(),
  market: text("market", { enum: MARKETS }).notNull(),
  symbol: text("symbol").notNull(),
  name: text("name").notNull(),
  sector: text("sector").notNull().default(""),
  thesis: text("thesis").notNull().default(""),
}, (t) => [uniqueIndex("assets_symbol").on(t.userId, t.market, t.symbol)]);

export const prices = table("prices", {
  id: id(),
  userId: userId(),
  assetId: uuid("asset_id").notNull().references(() => assets.id, { onDelete: "cascade" }),
  date: day("date").notNull(),
  close: precise("close").notNull(),
  source: text("source").notNull(),
}, (t) => [uniqueIndex("prices_day").on(t.assetId, t.date)]);

export const financials = table("financials", {
  id: id(),
  userId: userId(),
  assetId: uuid("asset_id").notNull().references(() => assets.id, { onDelete: "cascade" }),
  year: integer("year").notNull(),
  revenue: money("revenue"),
  netIncome: money("net_income"),
  equity: money("equity"),
  debt: money("debt"),
  shares: money("shares"),
  source: text("source").notNull(),
}, (t) => [uniqueIndex("financials_year").on(t.assetId, t.year)]);

export const dividends = table("dividends", {
  id: id(),
  userId: userId(),
  assetId: uuid("asset_id").notNull().references(() => assets.id, { onDelete: "cascade" }),
  exDate: day("ex_date").notNull(),
  perShare: precise("per_share").notNull(),
  source: text("source").notNull(),
});

export const portfolios = table("portfolios", {
  id: id(),
  userId: userId(),
  market: text("market", { enum: MARKETS }).notNull(),
  name: text("name").notNull(),
  currency: text("currency").notNull(),
  startingCash: money("starting_cash").notNull(),
  createdAt: createdAt(),
}, (t) => [index("portfolios_user").on(t.userId, t.market)]);

export const trades = table("trades", {
  id: id(),
  userId: userId(),
  portfolioId: uuid("portfolio_id").notNull().references(() => portfolios.id, { onDelete: "cascade" }),
  assetId: uuid("asset_id").notNull().references(() => assets.id, { onDelete: "restrict" }),
  side: text("side", { enum: ["buy", "sell"] }).notNull(),
  date: day("date").notNull(),
  quantity: precise("quantity").notNull(),
  price: precise("price").notNull(),
  fee: money("fee").notNull().default(0),
  createdAt: createdAt(),
}, (t) => [index("trades_portfolio").on(t.portfolioId, t.date)]);

export const journal = table("journal", {
  id: id(),
  userId: userId(),
  market: text("market", { enum: MARKETS }).notNull(),
  date: day("date").notNull(),
  symbol: text("symbol").notNull().default(""),
  title: text("title").notNull(),
  reasoning: text("reasoning").notNull(),
  emotion: text("emotion").notNull().default(""),
  /** Result in multiples of the amount risked: +2 means twice the risk was gained. */
  resultR: numeric("result_r", { precision: 8, scale: 2, mode: "number" }),
  mistake: text("mistake").notNull().default(""),
  lesson: text("lesson").notNull().default(""),
}, (t) => [index("journal_user").on(t.userId, t.market, t.date)]);

/** Log of the user's own visits to an authority's website, so rules are never assumed to be current. */
export const regulationChecks = table("regulation_checks", {
  id: id(),
  userId: userId(),
  authority: text("authority").notNull(),
  date: day("date").notNull(),
  finding: text("finding").notNull(),
  url: text("url").notNull().default(""),
});

/* ── AI mentor ────────────────────────────────────────────── */
export const mentorThreads = table("mentor_threads", {
  id: id(),
  userId: userId(),
  title: text("title").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("mentor_threads_user").on(t.userId, t.updatedAt)]);

export const mentorMessages = table("mentor_messages", {
  id: id(),
  userId: userId(),
  threadId: uuid("thread_id").notNull().references(() => mentorThreads.id, { onDelete: "cascade" }),
  role: text("role", { enum: ["user", "assistant"] }).notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
}, (t) => [index("mentor_messages_thread").on(t.threadId, t.createdAt)]);

/* ── Automations ──────────────────────────────────────────── */
export const automations = table("automations", {
  id: id(),
  userId: userId(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  enabled: boolean("enabled").notNull().default(false),
  graph: jsonb("graph").$type<Graph>().notNull(),
  /** Secret part of the web address that starts this automation. */
  token: text("token").notNull().unique().$defaultFn(() => randomBytes(24).toString("base64url")),
  dailyLimit: integer("daily_limit").notNull().default(200),
  nextRunAt: timestamp("next_run_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [index("automations_user").on(t.userId), index("automations_due").on(t.nextRunAt)]);

export const RUN_STATUSES = ["queued", "running", "success", "failed"] as const;
export const automationRuns = table("automation_runs", {
  id: id(),
  userId: userId(),
  automationId: uuid("automation_id").notNull().references(() => automations.id, { onDelete: "cascade" }),
  status: text("status", { enum: RUN_STATUSES }).notNull().default("queued"),
  source: text("source", { enum: ["manual", "webhook", "schedule"] }).notNull(),
  input: jsonb("input").$type<Record<string, unknown>>().notNull(),
  steps: jsonb("steps").$type<StepLog[]>().notNull().default([]),
  error: text("error"),
  createdAt: createdAt(),
  startedAt: timestamp("started_at", { withTimezone: true }),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
}, (t) => [index("automation_runs_recent").on(t.automationId, t.createdAt), index("automation_runs_status").on(t.status)]);

/** Keys for outside services. The value is encrypted and only ever sent to the one host it belongs to. */
export const automationSecrets = table("automation_secrets", {
  id: id(),
  userId: userId(),
  name: text("name").notNull(),
  host: text("host").notNull(),
  value: text("value").notNull(),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("automation_secret_name").on(t.userId, t.name)]);

/* ── Agent ────────────────────────────────────────────────── */
export const agentThreads = table("agent_threads", {
  id: id(),
  userId: userId(),
  title: text("title").notNull(),
  source: text("source", { enum: ["chat", "automation"] }).notNull().default("chat"),
  status: text("status", { enum: ["idle", "working", "waiting", "failed"] }).notNull().default("idle"),
  error: text("error"),
  /** Set while the agent works, so that only one loop can continue a conversation. */
  worker: uuid("worker"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("agent_threads_user").on(t.userId, t.updatedAt)]);

export const agentMessages = table("agent_messages", {
  id: id(),
  userId: userId(),
  threadId: uuid("thread_id").notNull().references(() => agentThreads.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  role: text("role", { enum: ["user", "assistant"] }).notNull(),
  /** The content blocks as JSON text: they must go back to the AI provider unchanged. */
  content: text("content").notNull(),
}, (t) => [uniqueIndex("agent_message_position").on(t.threadId, t.position)]);

export const AGENT_ACTION_STATUSES = ["pending", "approved", "running", "done", "failed", "declined"] as const;
export const agentActions = table("agent_actions", {
  id: id(),
  userId: userId(),
  threadId: uuid("thread_id").notNull().references(() => agentThreads.id, { onDelete: "cascade" }),
  toolUseId: text("tool_use_id").notNull(),
  tool: text("tool").notNull(),
  summary: text("summary").notNull(),
  input: jsonb("input").$type<Record<string, unknown>>().notNull(),
  status: text("status", { enum: AGENT_ACTION_STATUSES }).notNull(),
  result: text("result").notNull().default(""),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("agent_action_once").on(t.threadId, t.toolUseId), index("agent_actions_user").on(t.userId, t.status)]);

/** The user's own skills, and their changes to a starter skill (then `starter` holds its id). */
export const agentSkills = table("agent_skills", {
  id: id(),
  userId: userId(),
  starter: text("starter"),
  name: text("name").notNull(),
  description: text("description").notNull(),
  instructions: text("instructions").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("agent_skill_starter").on(t.userId, t.starter)]);
