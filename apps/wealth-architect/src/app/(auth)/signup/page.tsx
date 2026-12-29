import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm, Input, Submit } from "@/components/form";
import { signUp } from "@/server/actions/account";
import { signupsOpen } from "@/server/auth";

export const metadata: Metadata = { title: "Create your account" };
export const dynamic = "force-dynamic";

export default async function SignupPage() {
  if (!(await signupsOpen())) redirect("/login");
  return (
    <>
      <h1 className="text-2xl font-semibold">Create your account</h1>
      <p className="mt-2 mb-6 text-sm text-soft">Your records are stored in this installation's own database. After the first account, sign-ups close unless the server allows them.</p>
      <ActionForm action={signUp}>
        <Input label="Name" name="name" autoComplete="name" required maxLength={80} />
        <Input label="Email" name="email" type="email" autoComplete="email" required />
        <Input label="Password" name="password" type="password" autoComplete="new-password" required minLength={10} hint="At least 10 characters." />
        <Submit className="btn btn-main w-full">Create account</Submit>
      </ActionForm>
    </>
  );
}
