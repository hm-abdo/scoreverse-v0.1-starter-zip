import { Mark } from "@/components/nav";
import { currentUser } from "@/server/auth";
import { redirect } from "next/navigation";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await currentUser()) redirect("/");
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="flex flex-col justify-between gap-10 border-b border-line bg-panel p-6 sm:p-10 lg:border-r lg:border-b-0">
        <p className="flex items-center gap-3 font-semibold [font-stretch:115%]"><Mark />Wealth Architect 2036</p>
        <p className="max-w-[20ch] text-3xl leading-tight font-semibold [font-stretch:112%] sm:text-4xl lg:text-5xl">From skills to income. From income to assets. From assets to financial freedom.</p>
        <p className="hidden max-w-[55ch] text-sm text-soft lg:block">Learn valuable skills. Build valuable systems. Generate income. Acquire productive assets. Protect capital. Create freedom.</p>
      </section>
      <section className="flex items-center p-6 sm:p-10"><div className="w-full max-w-sm">{children}</div></section>
    </main>
  );
}
