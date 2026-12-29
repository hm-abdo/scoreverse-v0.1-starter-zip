import Link from "next/link";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

export function PageHeader({ title, intro, children }: { title: string; intro?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="max-w-[70ch]">
        <h1 className="text-2xl font-semibold sm:text-[1.75rem]">{title}</h1>
        {intro && <p className="mt-2 text-soft">{intro}</p>}
      </div>
      {children && <div className="no-print flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

export function Panel({ title, note, action, simulated, className = "", children }: { title?: string; note?: React.ReactNode; action?: React.ReactNode; simulated?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <section className={`min-w-0 rounded-panel border border-line bg-panel p-4 sm:p-5 ${simulated ? "drafted" : ""} ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div>
            <h2 className="flex flex-wrap items-center gap-2 font-semibold">{title}{simulated && <SimulatedTag />}</h2>
            {note && <p className="mt-1 max-w-[68ch] text-sm text-soft">{note}</p>}
          </div>
          {action && <div className="no-print flex flex-wrap gap-2">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export const SimulatedTag = () => <span className="drafted hatch rounded-[3px] border px-1.5 py-0.5 text-xs font-medium text-ink">Simulated</span>;

/** A row of figures that share one frame. Each states where it comes from. */
export function Figures({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <dl className={`grid grid-cols-2 gap-px overflow-hidden rounded-panel border border-line bg-line lg:grid-cols-4 ${className}`}>{children}</dl>;
}
export function Figure({ label, value, source, tone, simulated, href }: { label: string; value: React.ReactNode; source?: React.ReactNode; tone?: "good" | "bad"; simulated?: boolean; href?: string }) {
  return (
    <div className={`bg-panel p-4 ${simulated ? "hatch" : ""}`}>
      <dt className="text-sm text-soft">{href ? <Link href={href} className="link">{label}</Link> : label}</dt>
      <dd className={`mt-1 text-xl font-semibold [overflow-wrap:anywhere] ${tone === "good" ? "text-good" : tone === "bad" ? "text-bad" : ""}`}>{value}</dd>
      {source && <dd className="mt-1 text-xs text-soft">{source}</dd>}
    </div>
  );
}

export function Meter({ value, color = "var(--color-emerald)", label }: { value: number; color?: string; label: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden rounded-full bg-raised">
      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

export function Empty({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="rounded-[4px] bg-navy/60 px-4 py-6 text-sm text-soft">
      <p className="max-w-[60ch]">{children}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Notice({ tone = "warn", title, children }: { tone?: "warn" | "info"; title?: string; children: React.ReactNode }) {
  return (
    <aside className={`rounded-panel border bg-panel px-4 py-3 text-sm ${tone === "warn" ? "border-warn/60" : "border-line"}`}>
      {title && <p className={`font-semibold ${tone === "warn" ? "text-warn" : ""}`}>{title}</p>}
      <div className="max-w-[80ch] text-soft">{children}</div>
    </aside>
  );
}

export function Tag({ children, color }: { children: React.ReactNode; color?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-[3px] bg-raised px-1.5 py-0.5 text-xs font-medium whitespace-nowrap">
      {color && <span className="size-2 rounded-full" style={{ background: color }} />}
      {children}
    </span>
  );
}

export function Tabs({ items, current, label }: { items: { href: string; label: string; id: string }[]; current: string; label: string }) {
  return (
    <nav aria-label={label} className="no-print mb-6 flex gap-1 overflow-x-auto border-b border-line">
      {items.map((t) => (
        <Link key={t.id} href={t.href} aria-current={t.id === current ? "page" : undefined} className={`-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium ${t.id === current ? "border-emerald text-ink" : "border-transparent text-soft hover:text-ink"}`}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export const TableScroll = ({ children }: { children: React.ReactNode }) => <div className="relative overflow-x-auto">{children}</div>;

export function Md({ children }: { children: string }) {
  return <div className="prose-md"><Markdown remarkPlugins={[remarkGfm]}>{children}</Markdown></div>;
}
export const External = ({ href, children }: { href: string; children: React.ReactNode }) =>
  /^https?:\/\//.test(href) ? <a href={href} target="_blank" rel="noreferrer" className="link">{children}</a> : <>{children}</>;
