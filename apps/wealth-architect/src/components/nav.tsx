"use client";
import { Bot, GraduationCap, BookOpen, BriefcaseBusiness, ChartCandlestick, FolderKanban, Gauge, LayoutDashboard, MapPinned, Menu, MessagesSquare, Search, Settings, Wallet, Workflow, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { signOut } from "@/server/actions/account";

const LINKS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/roadmap", label: "Roadmap", icon: MapPinned },
  { href: "/learn", label: "Learning", icon: BookOpen },
  { href: "/mentor", label: "Mentor", icon: MessagesSquare },
  { href: "/agent", label: "Agent", icon: Bot },
  { href: "/skills", label: "Skills", icon: GraduationCap },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/business", label: "Business lab", icon: BriefcaseBusiness },
  { href: "/automations", label: "Automations", icon: Workflow },
  { href: "/invest", label: "Investments", icon: ChartCandlestick },
  { href: "/finance", label: "Finances", icon: Wallet },
  { href: "/performance", label: "Performance", icon: Gauge },
  { href: "/search", label: "Search", icon: Search },
  { href: "/settings", label: "Settings", icon: Settings },
];

/** The brand mark: five pillars under one beam. */
export const Mark = ({ className = "size-7" }: { className?: string }) => (
  <svg viewBox="0 0 28 28" className={className} aria-hidden>
    <path d="M2 7 14 2l12 5v2H2z" fill="var(--color-emerald)" />
    {[3, 8, 13, 18, 23].map((x) => <rect key={x} x={x} y="11" width="2.4" height="12" fill="var(--color-ink)" />)}
    <rect x="2" y="24.5" width="24" height="1.8" fill="var(--color-ink)" />
  </svg>
);
export const Brand = () => (
  <Link href="/" className="flex items-center gap-3">
    <Mark />
    <span className="leading-tight font-semibold [font-stretch:115%]">Wealth Architect<span className="block text-sm font-normal text-soft">2036</span></span>
  </Link>
);

function Links({ name }: { name: string }) {
  const path = usePathname();
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ul className="flex-1 space-y-0.5 overflow-y-auto py-1">
        {LINKS.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <li key={href}>
              <Link href={href} aria-current={active ? "page" : undefined} className={`flex min-h-10 items-center gap-3 rounded-[4px] px-3 text-sm font-medium ${active ? "bg-raised text-ink" : "text-soft hover:bg-panel hover:text-ink"}`}>
                <Icon className={`size-[18px] ${active ? "text-emerald" : ""}`} aria-hidden strokeWidth={1.75} />{label}
              </Link>
            </li>
          );
        })}
      </ul>
      <form action={signOut} className="border-t border-line px-3 pt-3 text-sm">
        <p className="truncate font-medium">{name}</p>
        <button className="py-1.5 text-soft hover:text-ink">Sign out</button>
      </form>
    </div>
  );
}

export function Navigation({ name }: { name: string }) {
  const menu = useRef<HTMLDialogElement>(null);
  const path = usePathname();
  useEffect(() => menu.current?.close(), [path]);
  return (
    <>
      <nav aria-label="Main" className="no-print sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-6 border-r border-line px-3 py-5 lg:flex">
        <div className="px-3"><Brand /></div>
        <Links name={name} />
      </nav>
      <div className="no-print sticky top-0 z-10 flex items-center justify-between border-b border-line bg-navy px-4 py-2.5 lg:hidden">
        <Brand />
        <button type="button" className="btn btn-quiet" aria-label="Open menu" onClick={() => menu.current?.showModal()}><Menu className="size-5" /></button>
      </div>
      <dialog ref={menu} aria-label="Menu" onClick={(e) => { if (e.target === e.currentTarget || (e.target as Element).closest("a")) e.currentTarget.close(); }} className="m-0 ml-auto h-dvh max-h-none w-72 max-w-[85vw] border-l border-line bg-navy text-ink">
        <nav aria-label="Main" className="flex h-full flex-col p-3 pb-5">
          <button type="button" className="btn btn-quiet mb-2 self-end" aria-label="Close menu" onClick={() => menu.current?.close()}><X className="size-5" /></button>
          <Links name={name} />
        </nav>
      </dialog>
    </>
  );
}
