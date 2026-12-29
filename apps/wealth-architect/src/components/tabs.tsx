"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";

export function Tabs({ items, current, label }: { items: { href: string; label: string; id: string }[]; current: string; label: string }) {
  const nav = useRef<HTMLElement>(null);
  // On narrow screens the row scrolls; bring the current tab into view without moving the page.
  useEffect(() => {
    const tab = nav.current?.querySelector<HTMLElement>("[aria-current]");
    if (nav.current && tab) nav.current.scrollLeft = tab.offsetLeft - (nav.current.clientWidth - tab.offsetWidth) / 2;
  }, [current]);
  return (
    <nav ref={nav} aria-label={label} className="no-print relative mb-6 flex gap-1 overflow-x-auto border-b border-line">
      {items.map((t) => (
        <Link key={t.id} href={t.href} aria-current={t.id === current ? "page" : undefined} className={`-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium ${t.id === current ? "border-emerald text-ink" : "border-transparent text-soft hover:text-ink"}`}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
