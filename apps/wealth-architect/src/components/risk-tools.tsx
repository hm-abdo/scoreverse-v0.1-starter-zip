"use client";
import { useState } from "react";
import { backtestCrossover, positionSize, type PricePoint } from "@/lib/investing";
import { money, number, percent, signedPercent } from "@/lib/format";
import { Chart } from "./chart";

function Num({ label, value, set, min = 0, step = "any" }: { label: string; value: string; set: (v: string) => void; min?: number; step?: number | "any" }) {
  return <label className="text-sm font-medium">{label}<input className="field mt-1.5" type="number" inputMode="decimal" min={min} step={step} value={value} onChange={(e) => set(e.target.value)} /></label>;
}

export function PositionCalculator({ currency }: { currency: string }) {
  const [v, setV] = useState({ capital: "10000", risk: "1", entry: "", stop: "", target: "" });
  const set = (k: keyof typeof v) => (value: string) => setV({ ...v, [k]: value });
  const entry = Number(v.entry), stop = Number(v.stop), target = Number(v.target);
  const p = v.entry && v.stop ? positionSize(Number(v.capital), Number(v.risk), entry, stop) : null;
  const reward = p && target > entry ? (target - entry) / (entry - stop) : null;
  return (
    <div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        <Num label={`Capital (${currency})`} value={v.capital} set={set("capital")} /><Num label="Risk (%)" value={v.risk} set={set("risk")} /><Num label="Entry price" value={v.entry} set={set("entry")} /><Num label="Stop price" value={v.stop} set={set("stop")} /><Num label="Target (optional)" value={v.target} set={set("target")} />
      </div>
      <div className="mt-4 text-sm" aria-live="polite">
        {p ? (
          <>
            <p className="text-base"><strong>{number(p.quantity, 6)} units</strong> for {money(p.cost, currency, 2)}. If the stop is hit you lose about {money(p.loss, currency, 2)}, before fees.</p>
            {p.capped && <p className="mt-1 text-warn">Limited to the capital you have. The risk rule alone would need borrowed money.</p>}
            {reward !== null && <p className="mt-1">Reward to risk {number(reward, 2)} : 1. You break even with {percent(1 / (1 + reward))} successful trades, before fees.</p>}
            <p className="mt-1 text-soft">Prices can jump past a stop, so the loss can be larger.</p>
          </>
        ) : <p className="text-soft">{v.entry && v.stop ? "The stop must be below the entry price: this calculator covers buying only." : "Enter an entry and a stop price."}</p>}
      </div>
    </div>
  );
}

export function StrategyTester({ assets }: { assets: { id: string; label: string; prices: PricePoint[]; currency: string; sources: string }[] }) {
  const [id, setId] = useState(assets[0]?.id ?? "");
  const [fast, setFast] = useState("20");
  const [slow, setSlow] = useState("50");
  const [fee, setFee] = useState("0.5");
  const asset = assets.find((a) => a.id === id);
  if (!asset) return <p className="text-sm text-soft">Add prices to an asset on your watchlist first. The test needs at least 60 daily prices with the default settings.</p>;
  const f = Math.floor(Number(fast)), s = Math.floor(Number(slow)), cost = Number(fee);
  const valid = f >= 1 && s > f && cost >= 0 && cost < 20;
  const r = valid ? backtestCrossover(asset.prices, f, s, cost) : null;
  const rows = r ? [["Result", signedPercent(r.strategyReturn), signedPercent(r.holdReturn)], ["Largest fall", percent(r.strategyDrawdown, 1), percent(r.holdDrawdown, 1)], ["Completed trades", String(r.roundTrips), "None"], ["Profitable trades", r.roundTrips ? `${r.wins} of ${r.roundTrips}` : "None", "Not applicable"]] : [];
  return (
    <div>
      <p className="mb-4 max-w-[68ch] text-sm text-soft">Rule: hold the asset while the short moving average is above the long one, otherwise hold cash. The signal of one close is traded at the next close.</p>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <label className="text-sm font-medium">Asset<select className="field mt-1.5" value={id} onChange={(e) => setId(e.target.value)}>{assets.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></label>
        <Num label="Short average (days)" value={fast} set={setFast} min={1} step={1} /><Num label="Long average (days)" value={slow} set={setSlow} min={2} step={1} /><Num label="Fee per trade (%)" value={fee} set={setFee} />
      </div>
      {r ? (
        <div className="mt-5">
          <Chart label="Value of 100 invested, strategy against holding" unit={{ kind: "number" }} xFormat="date" zeroBased={false} data={r.points.map((p) => ({ x: p.date, strategy: p.strategy, hold: p.hold }))} series={[{ key: "strategy", name: "Strategy (simulated)", color: "#338ced" }, { key: "hold", name: "Buy and hold (simulated)", color: "#e76624", dashed: true }]} />
          <table className="table mt-4"><thead><tr><th>From 100 at the start</th><th className="num">Strategy</th><th className="num">Buy and hold</th></tr></thead><tbody>{rows.map((x) => <tr key={x[0]}><td>{x[0]}</td><td className="num">{x[1]}</td><td className="num">{x[2]}</td></tr>)}</tbody></table>
          <p className="mt-3 text-xs text-soft">Prices: {asset.sources}. Past results do not predict future results. If you change the settings until the past looks good, the test proves nothing.</p>
        </div>
      ) : <p className="mt-4 text-sm text-warn">{!valid ? "The long average must be longer than the short one, and the fee below 20%." : `This asset has ${asset.prices.length} prices. These settings need at least ${s + 2}.`}</p>}
    </div>
  );
}
