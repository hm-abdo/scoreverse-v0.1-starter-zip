import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { DocResults } from "@/components/doc-results";
import { Area, DeleteButton, FormDialog, Hidden, Input } from "@/components/form";
import { TransactionDialog, TransactionTable } from "@/components/transactions";
import { Empty, External, Figure, Figures, PageHeader, Panel, Tabs } from "@/components/ui";
import { VentureDialog } from "@/components/venture-dialog";
import { DOC_KINDS, findDocKind, type DocKind } from "@/content/business-tools";
import { getDb } from "@/db";
import { ventureDocs } from "@/db/schema";
import { profit, totals } from "@/lib/finance";
import { date, money, percent } from "@/lib/format";
import { deleteDoc, deleteVenture, saveDoc } from "@/server/actions/business";
import { requireUser } from "@/server/auth";
import { getProjects, getSettings, getTransactions, getVentures } from "@/server/data";

export const metadata: Metadata = { title: "Business" };
type Doc = typeof ventureDocs.$inferSelect;

function DocDialog({ kind, ventureId, doc }: { kind: DocKind; ventureId: string; doc?: Doc }) {
  return (
    <FormDialog wide button={doc ? "Edit" : `Add ${kind.name.toLowerCase()}`} className={doc ? "btn btn-quiet" : "btn btn-main"} title={kind.name} action={saveDoc}>
      <Hidden values={{ ventureId, kind: kind.id, ...(doc && { id: doc.id }) }} />
      <Input label="Title" name="title" required defaultValue={doc?.title ?? (kind.single ? kind.name : "")} />
      <div className="grid gap-4 sm:grid-cols-2">
        {kind.fields.map((f) => f.type === "area"
          ? <Area key={f.id} label={f.label} name={f.id} hint={f.hint} defaultValue={doc?.data[f.id]} className="sm:col-span-2" />
          : <Input key={f.id} label={f.label} name={f.id} hint={f.hint} defaultValue={doc?.data[f.id]} {...(f.type === "number" && { type: "number", min: f.min ?? 0, max: f.max })} />)}
      </div>
    </FormDialog>
  );
}

const CANVAS_AREAS = '"partners activities value relationships segments" "partners resources value channels segments" "costs costs costs revenue revenue"';

export default async function VenturePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tool?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const { tool = "results" } = await searchParams;
  const [ventures, projects, allTx, settings] = await Promise.all([getVentures(user.id), getProjects(user.id), getTransactions(user.id), getSettings(user.id)]);
  const venture = ventures.find((v) => v.id === id);
  if (!venture) notFound();
  const kind = findDocKind(tool);
  const docs = kind ? await (await getDb()).select().from(ventureDocs).where(and(eq(ventureDocs.ventureId, id), eq(ventureDocs.userId, user.id), eq(ventureDocs.kind, kind.id))).orderBy(desc(ventureDocs.updatedAt)) : [];
  const tx = allTx.filter((t) => t.ventureId === id);
  const t = totals(tx);
  const cur = settings.currency;
  const links = { projects, ventures };
  return (
    <>
      <p className="mb-3 text-sm text-soft"><Link className="link" href="/business">Business lab</Link></p>
      <PageHeader title={venture.name} intro={<span className="whitespace-pre-line">{venture.summary || `${venture.model}, stage: ${venture.stage}`}</span>}>
        <VentureDialog venture={venture} />
        <DeleteButton action={deleteVenture} values={{ id }} what={`"${venture.name}"`} consequence="Its research and plans are deleted too. Financial entries are kept. This cannot be undone." className="btn" />
      </PageHeader>
      <Tabs label="Business tools" current={kind?.id ?? "results"} items={[{ id: "results", label: "Results", href: `/business/${id}` }, ...DOC_KINDS.map((k) => ({ id: k.id, label: k.plural, href: `/business/${id}?tool=${k.id}` }))]} />
      {!kind ? (
        <>
          <Figures className="mb-5">
            <Figure label="Income" value={money(t.business_income, cur)} source="All linked entries" />
            <Figure label="Expenses" value={money(t.business_expense, cur)} source="All linked entries" />
            <Figure label="Profit" value={money(profit(t), cur)} tone={tx.length ? (profit(t) >= 0 ? "good" : "bad") : undefined} source="Income minus expenses" />
            <Figure label="Margin" value={t.business_income ? percent(profit(t) / t.business_income) : "No income yet"} source={`${venture.model}, stage: ${venture.stage}`} />
          </Figures>
          <Panel title="Income and expenses" action={<TransactionDialog links={links} defaults={{ ventureId: id }} />}>
            {tx.length ? <TransactionTable rows={tx} currency={cur} links={links} /> : <Empty>No entries yet. Add the first income or expense of this business.</Empty>}
          </Panel>
        </>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><p className="max-w-[60ch] text-soft">{kind.purpose}</p>{(!kind.single || !docs.length) && <DocDialog kind={kind} ventureId={id} />}</div>
          {docs.length === 0 && <Empty>Nothing here yet. Label what you know as evidence and what you believe as an assumption.</Empty>}
          <div className={`grid gap-5 ${kind.single ? "" : "xl:grid-cols-2"}`}>
            {docs.map((doc) => (
              <Panel key={doc.id} title={doc.title} note={`Updated ${date(doc.updatedAt.toISOString())}`} action={<><DocDialog kind={kind} ventureId={id} doc={doc} /><DeleteButton action={deleteDoc} values={{ id: doc.id }} what={`"${doc.title}"`} /></>}>
                <DocResults kind={kind.id} data={doc.data} currency={cur} />
                {kind.id === "canvas" ? (
                  <dl className="grid gap-2 lg:[grid-template-areas:var(--areas)] lg:grid-cols-5" style={{ "--areas": CANVAS_AREAS } as React.CSSProperties}>
                    {kind.fields.map((f) => <div key={f.id} style={{ gridArea: undefined, "--area": f.id } as React.CSSProperties} className="min-h-24 rounded-[4px] border border-line bg-navy p-3 text-sm lg:[grid-area:var(--area)]"><dt className="font-medium">{f.label}</dt><dd className="mt-1.5 whitespace-pre-line text-soft [overflow-wrap:anywhere]">{doc.data[f.id] || "Empty"}</dd></div>)}
                  </dl>
                ) : !["projection", "pricing", "funnel"].includes(kind.id) ? (
                  <dl className="mt-3 space-y-3 text-sm">
                    {kind.fields.filter((f) => doc.data[f.id]).map((f) => <div key={f.id}><dt className="text-soft">{f.label}</dt><dd className="max-w-[75ch] whitespace-pre-line [overflow-wrap:anywhere]">{f.id === "url" ? <External href={doc.data[f.id]!}>{doc.data[f.id]}</External> : doc.data[f.id]}</dd></div>)}
                  </dl>
                ) : doc.data.basis ? <p className="mt-3 text-sm text-soft">Figures are: {doc.data.basis}</p> : null}
              </Panel>
            ))}
          </div>
        </>
      )}
    </>
  );
}
