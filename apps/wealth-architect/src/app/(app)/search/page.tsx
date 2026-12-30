import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { Empty, PageHeader, Panel } from "@/components/ui";
import { LESSONS } from "@/content";
import { getDb } from "@/db";
import * as s from "@/db/schema";
import { date } from "@/lib/format";
import { getSkills } from "@/server/agent/skills";
import { requireUser } from "@/server/auth";

export const metadata: Metadata = { title: "Search" };
const LIMIT = 10;

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requireUser();
  const q = ((await searchParams).q ?? "").trim().slice(0, 100);
  const db = await getDb();
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const groups: { title: string; items: { href: string; title: string; detail: string }[] }[] = [];
  if (q) {
    const [projects, ventures, docs, assets, journal, tasks, tx, notes, flows] = await Promise.all([
      db.select().from(s.projects).where(and(eq(s.projects.userId, user.id), or(ilike(s.projects.title, like), ilike(s.projects.objective, like), ilike(s.projects.notes, like), ilike(s.projects.results, like)))).limit(LIMIT),
      db.select().from(s.ventures).where(and(eq(s.ventures.userId, user.id), or(ilike(s.ventures.name, like), ilike(s.ventures.summary, like)))).limit(LIMIT),
      db.select().from(s.ventureDocs).where(and(eq(s.ventureDocs.userId, user.id), ilike(s.ventureDocs.title, like))).limit(LIMIT),
      db.select().from(s.assets).where(and(eq(s.assets.userId, user.id), or(ilike(s.assets.symbol, like), ilike(s.assets.name, like), ilike(s.assets.thesis, like)))).limit(LIMIT),
      db.select().from(s.journal).where(and(eq(s.journal.userId, user.id), or(ilike(s.journal.title, like), ilike(s.journal.reasoning, like), ilike(s.journal.lesson, like), ilike(s.journal.symbol, like)))).orderBy(desc(s.journal.date)).limit(LIMIT),
      db.select().from(s.tasks).where(and(eq(s.tasks.userId, user.id), ilike(s.tasks.title, like))).limit(LIMIT),
      db.select().from(s.transactions).where(and(eq(s.transactions.userId, user.id), or(ilike(s.transactions.description, like), ilike(s.transactions.category, like)))).orderBy(desc(s.transactions.date)).limit(LIMIT),
      db.select().from(s.lessonProgress).where(and(eq(s.lessonProgress.userId, user.id), or(ilike(s.lessonProgress.notes, like), ilike(s.lessonProgress.exercise, like)))).limit(LIMIT),
      db.select({ id: s.automations.id, name: s.automations.name, enabled: s.automations.enabled }).from(s.automations).where(and(eq(s.automations.userId, user.id), or(ilike(s.automations.name, like), ilike(s.automations.description, like)))).limit(LIMIT),
    ]);
    const lower = q.toLowerCase();
    const noted = new Set(notes.map((n) => n.lessonId));
    const lessons = LESSONS.filter(({ lesson }) => noted.has(lesson.id) || lesson.title.toLowerCase().includes(lower) || lesson.body.toLowerCase().includes(lower))
      .sort((a, b) => Number(b.lesson.title.toLowerCase().includes(lower)) - Number(a.lesson.title.toLowerCase().includes(lower))).slice(0, LIMIT);
    groups.push(
      { title: "Lessons", items: lessons.map((l) => ({ href: `/learn/lesson/${l.lesson.id}`, title: l.lesson.title, detail: noted.has(l.lesson.id) ? "Found in your notes" : l.module.title })) },
      { title: "Projects", items: projects.map((p) => ({ href: `/projects/${p.id}`, title: p.title, detail: p.status })) },
      { title: "Businesses", items: [...ventures.map((v) => ({ href: `/business/${v.id}`, title: v.name, detail: v.model })), ...docs.map((d) => ({ href: `/business/${d.ventureId}?tool=${d.kind}`, title: d.title, detail: "Business document" }))] },
      { title: "Automations", items: flows.map((a) => ({ href: `/automations/${a.id}`, title: a.name, detail: a.enabled ? "On" : "Off" })) },
      { title: "Skills", items: (await getSkills(user.id)).filter((x) => `${x.name} ${x.description} ${x.instructions}`.toLowerCase().includes(lower)).slice(0, LIMIT).map((x) => ({ href: "/skills", title: x.name, detail: x.enabled ? "On" : "Off" })) },
      { title: "Watchlists", items: assets.map((a) => ({ href: `/invest/${a.market}/${encodeURIComponent(a.symbol)}`, title: `${a.symbol}, ${a.name}`, detail: a.market === "bvc" ? "Casablanca" : "Crypto" })) },
      { title: "Journal", items: journal.map((j) => ({ href: `/invest/${j.market}?view=journal`, title: j.title, detail: date(j.date) })) },
      { title: "Tasks", items: tasks.map((t) => ({ href: t.projectId ? `/projects/${t.projectId}` : "/", title: t.title, detail: t.doneOn ? "Done" : t.due ? `Due ${date(t.due)}` : "Open" })) },
      { title: "Financial entries", items: tx.map((t) => ({ href: `/finance?${new URLSearchParams({ view: "entries", q })}`, title: t.description || t.category, detail: date(t.date) })) },
    );
  }
  const found = groups.filter((g) => g.items.length);
  return (
    <>
      <PageHeader title="Search" intro="Lessons, notes, projects, businesses, automations, skills, watchlists, journal, tasks and financial entries." />
      <form role="search" className="mb-6 flex max-w-2xl gap-2"><label className="sr-only" htmlFor="q">Search for</label><input id="q" name="q" type="search" autoFocus defaultValue={q} className="field" /><button className="btn btn-main">Search</button></form>
      {q && !found.length && <Empty>Nothing found for “{q}”.</Empty>}
      <div className="grid gap-5 lg:grid-cols-2">
        {found.map((g) => <Panel key={g.title} title={g.title} note={g.items.length === LIMIT ? `First ${LIMIT} results` : undefined}><ul className="divide-y divide-line/60 text-sm">{g.items.map((i, n) => <li key={n} className="flex justify-between gap-4 py-2"><Link className="link min-w-0" href={i.href}>{i.title}</Link><span className="shrink-0 text-soft">{i.detail}</span></li>)}</ul></Panel>)}
      </div>
    </>
  );
}
