import type { Metadata } from "next";
import Link from "next/link";
import { IdeaGenerator } from "@/components/idea-generator";
import { PageHeader } from "@/components/ui";
import { createVenture } from "@/server/actions/business";
import { requireUser } from "@/server/auth";

export const metadata: Metadata = { title: "Business ideas" };

export default async function IdeasPage() {
  await requireUser();
  return (
    <>
      <p className="mb-3 text-sm text-soft"><Link className="link" href="/business">Business lab</Link></p>
      <PageHeader title="Business idea generator" intro="Combines common problems of small businesses with ways to solve them. Each idea is a starting hypothesis, not market research: run the first test before you build." />
      <IdeaGenerator save={createVenture} />
    </>
  );
}
