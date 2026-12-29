import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { Mark } from "@/components/nav";
import { PrintButton } from "@/components/print-button";
import { findPillar } from "@/content";
import { getDb } from "@/db";
import { certificates } from "@/db/schema";
import { date } from "@/lib/format";
import { requireUser } from "@/server/auth";

export const metadata: Metadata = { title: "Certificate" };

export default async function CertificatePage({ params }: { params: Promise<{ pillar: string }> }) {
  const user = await requireUser();
  const pillar = findPillar((await params).pillar);
  if (!pillar) notFound();
  const [certificate] = await (await getDb()).select().from(certificates).where(and(eq(certificates.userId, user.id), eq(certificates.pillar, pillar.id)));
  if (!certificate) notFound();
  return (
    <>
      <div className="mb-5"><PrintButton /></div>
      <div className="max-w-3xl border-2 border-emerald bg-panel p-8 sm:p-14">
        <Mark className="size-12" />
        <p className="mt-10 text-soft">Certificate of completion</p>
        <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">{user.name}</h1>
        <p className="mt-6 max-w-[50ch] text-lg">completed all {pillar.modules.flatMap((m) => m.lessons).length} lessons and passed all {pillar.modules.length} quizzes of <strong>{pillar.name}</strong> with an average best score of {certificate.averageScore}%.</p>
        <p className="mt-10">{date(certificate.issuedAt.toISOString())}</p>
        <p className="mt-10 border-t border-line pt-4 text-sm text-soft">Issued internally by Wealth Architect 2036 for personal records. Not an accredited qualification. Reference {certificate.id.slice(0, 8)}.</p>
      </div>
    </>
  );
}
