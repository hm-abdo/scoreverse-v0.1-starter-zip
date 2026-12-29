import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm, Input, Submit } from "@/components/form";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { signIn } from "@/server/actions/account";
import { signupsOpen } from "@/server/auth";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const [first] = await (await getDb()).select({ id: users.id }).from(users).limit(1);
  if (!first) redirect("/signup");
  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold">Sign in</h1>
      <ActionForm action={signIn}>
        <Input label="Email" name="email" type="email" autoComplete="email" required />
        <Input label="Password" name="password" type="password" autoComplete="current-password" required />
        <Submit className="btn btn-main w-full">Sign in</Submit>
      </ActionForm>
      {(await signupsOpen()) && <p className="mt-6 text-sm text-soft">No account yet? <Link className="link text-ink" href="/signup">Create one</Link></p>}
    </>
  );
}
