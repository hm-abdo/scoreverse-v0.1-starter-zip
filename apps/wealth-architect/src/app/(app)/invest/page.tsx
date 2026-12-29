import type { Metadata } from "next";
import Link from "next/link";
import { Notice, PageHeader, Panel } from "@/components/ui";
import { plural } from "@/lib/format";
import { requireUser } from "@/server/auth";
import { getMarket } from "@/server/data";

export const metadata: Metadata = { title: "Investments" };

export default async function InvestPage() {
  const user = await requireUser();
  const [bvc, crypto] = await Promise.all([getMarket(user.id, "bvc"), getMarket(user.id, "crypto")]);
  const markets = [
    { id: "bvc", name: "Bourse de Casablanca", text: "Company profiles, financial ratios, dividends, comparison and simulated portfolios in dirhams.", data: bvc },
    { id: "crypto", name: "Cryptocurrency", text: "BTC and ETH study, position sizing, strategy tests and paper trading in US dollars.", data: crypto },
  ];
  return (
    <>
      <PageHeader title="Investment centre" intro="A place to study and practise. It holds no real money: record your real holdings in Finances." />
      <div className="grid gap-5 lg:grid-cols-2">
        {markets.map((m) => (
          <Panel key={m.id} title={m.name}>
            <p className="text-soft">{m.text}</p>
            <p className="my-4 text-sm">{plural(m.data.assets.length, "asset")} on the watchlist, {plural(m.data.portfolios.length, "simulated portfolio")}</p>
            <div className="flex flex-wrap gap-2"><Link className="btn btn-main" href={`/invest/${m.id}`}>Open {m.id === "bvc" ? "Casablanca" : "crypto"}</Link><Link className="btn" href={`/learn/${m.id}`}>Study the lessons</Link></div>
          </Panel>
        ))}
      </div>
      <div className="mt-5"><Notice title="Education, not financial advice">
        The app has no live market feed. Every price shows its date and source, and prices can be old. Shares can lose value. Crypto trading is highly risky, and most active traders lose money.
      </Notice></div>
    </>
  );
}
