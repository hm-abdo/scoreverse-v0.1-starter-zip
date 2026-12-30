import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { AgentChat } from "@/components/agent-chat";
import { DeleteButton } from "@/components/form";
import { Notice, PageHeader, Panel } from "@/components/ui";
import { getDb } from "@/db";
import { agentThreads } from "@/db/schema";
import { deleteAgentThread } from "@/server/actions/agent";
import { view } from "@/server/agent/loop";
import { getSkills } from "@/server/agent/skills";
import { requireUser } from "@/server/auth";
import { mentorEnabled } from "@/server/mentor";

export const metadata: Metadata = { title: "Agent" };

export default async function AgentPage({ searchParams }: { searchParams: Promise<{ thread?: string; skill?: string }> }) {
  const user = await requireUser();
  const { thread = "", skill = "" } = await searchParams;
  const current = z.uuid().safeParse(thread).success ? await view(thread, user.id) : null;
  if (thread && !current) notFound();
  const threads = await (await getDb()).select().from(agentThreads).where(eq(agentThreads.userId, user.id)).orderBy(desc(agentThreads.updatedAt)).limit(50);
  const skills = (await getSkills(user.id)).filter((s) => s.enabled).map(({ id, name }) => ({ id, name }));
  const ready = mentorEnabled();
  return (
    <>
      <PageHeader title="Agent" intro="Say what you want done. The agent uses your tasks, projects and automations, and asks before it sends, switches on, overwrites or records money.">
        {current && <a className="btn" href="/agent">New conversation</a>}
      </PageHeader>
      {!ready && <div className="mb-6"><Notice tone="info" title="The agent is not connected yet">Add an Anthropic API key as ANTHROPIC_API_KEY on the server and restart the app.</Notice></div>}
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0">
          <AgentChat initial={current} ready={ready} skills={skills} chosen={skills.some((s) => s.id === skill) ? skill : ""} />
          <p className="mt-3 max-w-[70ch] text-xs text-soft">Your messages, your skills and the records the agent reads are sent to Anthropic, at your cost. Financial totals are only read after you approve. The agent can make mistakes, so read what you approve.</p>
        </div>
        <Panel title="Conversations" className="self-start">
          {threads.length ? (
            <ul className="divide-y divide-line/60 text-sm">
              {threads.map((t) => <li key={t.id} className="flex items-center justify-between gap-3 py-1.5"><span className="min-w-0"><Link className="link block truncate" aria-current={t.id === current?.id ? "page" : undefined} href={`/agent?thread=${t.id}`}>{t.title}</Link>{(t.status === "waiting" || t.source === "automation") && <span className={`text-xs ${t.status === "waiting" ? "text-warn" : "text-soft"}`}>{t.status === "waiting" ? "Waiting for your decision" : "Started by an automation"}</span>}</span><DeleteButton action={deleteAgentThread} values={{ id: t.id }} what="this conversation" /></li>)}
            </ul>
          ) : <p className="text-sm text-soft">No conversations yet.</p>}
        </Panel>
      </div>
    </>
  );
}
