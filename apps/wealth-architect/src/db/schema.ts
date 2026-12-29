import { sql } from "drizzle-orm";
import { customType, date, index, integer, jsonb, numeric, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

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
export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: createdAt(),
});

export const sessions = pgTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: userId(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const loginAttempts = pgTable("login_attempts", {
  id: id(),
  email: text("email").notNull(),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("login_attempts_email").on(t.email, t.at)]);

export const settings = pgTable("settings", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  allocation: jsonb("allocation").$type<Record<string, number>>().notNull(),
  weeklyHours: numeric("weekly_hours", { precision: 5, scale: 1, mode: "number" }).notNull().default(10),
  currency: text("currency").notNull().default("MAD"),
  fiMonthlySpending: money("fi_monthly_spending").notNull().default(0),
  withdrawalRate: numeric("withdrawal_rate", { precision: 5, scale: 2, mode: "number" }).notNull().default(3.5),
});

/* ── Learning ─────────────────────────────────────────────── */
export const lessonProgress = pgTable("lesson_progress", {
  userId: userId(),
  lessonId: text("lesson_id").notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  exercise: text("exercise").notNull().default(""),
  notes: text("notes").notNull().default(""),
}, (t) => [primaryKey({ columns: [t.userId, t.lessonId] })]);

export const quizAttempts = pgTable("quiz_attempts", {
  id: id(),
  userId: userId(),
  moduleId: text("module_id").notNull(),
  score: integer("score").notNull(),
  total: integer("total").notNull(),
  answers: jsonb("answers").$type<number[]>().notNull(),
  createdAt: createdAt(),
}, (t) => [index("quiz_user").on(t.userId, t.moduleId)]);

export const studySessions = pgTable("study_sessions", {
  id: id(),
  userId: userId(),
  pillar: text("pillar").notNull(),
  minutes: integer("minutes").notNull(),
  date: day("date").notNull(),
  note: text("note").notNull().default(""),
}, (t) => [index("study_user_date").on(t.userId, t.date)]);

export const certificates = pgTable("certificates", {
  id: id(),
  userId: userId(),
  pillar: text("pillar").notNull(),
  issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
  averageScore: integer("average_score").notNull(),
}, (t) => [uniqueIndex("certificate_once").on(t.userId, t.pillar)]);

/** Roadmap milestones that have been reached. Their text lives in src/content/roadmap.ts. */
export const milestones = pgTable("milestones", {
  userId: userId(),
  milestoneId: text("milestone_id").notNull(),
  reachedOn: day("reached_on").notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.milestoneId] })]);

/* ── Projects and tasks ───────────────────────────────────── */
export const PROJECT_STATUSES = ["planned", "active", "paused", "completed", "abandoned"] as const;
export const projects = pgTable("projects", {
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

export const tasks = pgTable("tasks", {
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

export const projectFiles = pgTable("project_files", {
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
export const ventures = pgTable("ventures", {
  id: id(),
  userId: userId(),
  name: text("name").notNull(),
  summary: text("summary").notNull().default(""),
  model: text("model").notNull(),
  stage: text("stage", { enum: VENTURE_STAGES }).notNull().default("idea"),
  createdAt: createdAt(),
}, (t) => [index("ventures_user").on(t.userId)]);

export const ventureDocs = pgTable("venture_docs", {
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
export const transactions = pgTable("transactions", {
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

export const balanceItems = pgTable("balance_items", {
  id: id(),
  userId: userId(),
  type: text("type", { enum: ["asset", "liability"] }).notNull(),
  category: text("category").notNull(),
  name: text("name").notNull(),
  value: money("value").notNull(),
  asOf: day("as_of").notNull(),
  source: text("source").notNull().default("Entered manually"),
}, (t) => [index("balance_user").on(t.userId)]);

export const netWorthHistory = pgTable("net_worth_history", {
  userId: userId(),
  date: day("date").notNull(),
  assets: money("assets").notNull(),
  liabilities: money("liabilities").notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.date] })]);

export const monthlyTargets = pgTable("monthly_targets", {
  userId: userId(),
  kind: text("kind", { enum: TRANSACTION_KINDS }).notNull(),
  amount: money("amount").notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.kind] })]);

export const GOAL_METRICS = ["net_worth", "business_revenue_month", "invested_assets", "manual"] as const;
export const goals = pgTable("goals", {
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
export const assets = pgTable("assets", {
  id: id(),
  userId: userId(),
  market: text("market", { enum: MARKETS }).notNull(),
  symbol: text("symbol").notNull(),
  name: text("name").notNull(),
  sector: text("sector").notNull().default(""),
  thesis: text("thesis").notNull().default(""),
}, (t) => [uniqueIndex("assets_symbol").on(t.userId, t.market, t.symbol)]);

export const prices = pgTable("prices", {
  id: id(),
  userId: userId(),
  assetId: uuid("asset_id").notNull().references(() => assets.id, { onDelete: "cascade" }),
  date: day("date").notNull(),
  close: precise("close").notNull(),
  source: text("source").notNull(),
}, (t) => [uniqueIndex("prices_day").on(t.assetId, t.date)]);

export const financials = pgTable("financials", {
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

export const dividends = pgTable("dividends", {
  id: id(),
  userId: userId(),
  assetId: uuid("asset_id").notNull().references(() => assets.id, { onDelete: "cascade" }),
  exDate: day("ex_date").notNull(),
  perShare: precise("per_share").notNull(),
  source: text("source").notNull(),
});

export const portfolios = pgTable("portfolios", {
  id: id(),
  userId: userId(),
  market: text("market", { enum: MARKETS }).notNull(),
  name: text("name").notNull(),
  currency: text("currency").notNull(),
  startingCash: money("starting_cash").notNull(),
  createdAt: createdAt(),
}, (t) => [index("portfolios_user").on(t.userId, t.market)]);

export const trades = pgTable("trades", {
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

export const journal = pgTable("journal", {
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
export const regulationChecks = pgTable("regulation_checks", {
  id: id(),
  userId: userId(),
  authority: text("authority").notNull(),
  date: day("date").notNull(),
  finding: text("finding").notNull(),
  url: text("url").notNull().default(""),
});

/* ── AI mentor ────────────────────────────────────────────── */
export const mentorThreads = pgTable("mentor_threads", {
  id: id(),
  userId: userId(),
  title: text("title").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("mentor_threads_user").on(t.userId, t.updatedAt)]);

export const mentorMessages = pgTable("mentor_messages", {
  id: id(),
  userId: userId(),
  threadId: uuid("thread_id").notNull().references(() => mentorThreads.id, { onDelete: "cascade" }),
  role: text("role", { enum: ["user", "assistant"] }).notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
}, (t) => [index("mentor_messages_thread").on(t.threadId, t.createdAt)]);
