"use client";
import { useState } from "react";
import { MOROCCAN_COMPANIES } from "@/content/companies";
import { addAsset, addTrade } from "@/server/actions/investing";
import { FormDialog, Hidden, Input, Select } from "./form";

export function AddCompany({ existing }: { existing: string[] }) {
  const options = MOROCCAN_COMPANIES.filter((c) => !existing.includes(c.symbol));
  const [choice, setChoice] = useState("");
  const company = options.find((c) => c.symbol === choice);
  return (
    <FormDialog button="Add company" className="btn btn-main" title="Add a company to the watchlist" action={addAsset} submit="Add company">
      <label className="block text-sm font-medium">Choose from a list<select className="field mt-1.5" value={choice} onChange={(e) => setChoice(e.target.value)}><option value="">Enter it myself</option>{options.map((c) => <option key={c.symbol} value={c.symbol}>{c.symbol}, {c.name}</option>)}</select></label>
      <div key={choice} className="space-y-4">
        <Hidden values={{ market: "bvc" }} />
        <div className="grid gap-4 sm:grid-cols-2"><Input label="Ticker" name="symbol" required maxLength={12} defaultValue={company?.symbol} /><Input label="Sector" name="sector" defaultValue={company?.sector} /></div>
        <Input label="Company" name="name" required defaultValue={company?.name} />
      </div>
      <p className="text-xs text-soft">The list is a starting point written from general knowledge. Confirm the ticker and that the company is still listed on casablanca-bourse.com.</p>
    </FormDialog>
  );
}

export type TradeAsset = { id: string; symbol: string; close: number | null; date: string | null };
export function TradeDialog({ portfolioId, assets, today, currency, defaultFee }: { portfolioId: string; assets: TradeAsset[]; today: string; currency: string; defaultFee?: string }) {
  const [assetId, setAssetId] = useState(assets[0]?.id ?? "");
  const asset = assets.find((a) => a.id === assetId);
  return (
    <FormDialog button="Record simulated trade" className="btn btn-main" title="Record a simulated trade" action={addTrade} submit="Record trade">
      <Hidden values={{ portfolioId }} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Side" name="side" options={[{ value: "buy", label: "Buy" }, { value: "sell", label: "Sell" }]} />
        <Select label="Asset" name="assetId" value={assetId} onChange={(e) => setAssetId(e.target.value)} options={assets.map((a) => ({ value: a.id, label: a.symbol }))} />
        <Input label="Quantity" name="quantity" type="number" min={0} required />
        <Input key={assetId} label={`Price (${currency})`} name="price" type="number" min={0} required defaultValue={asset?.close ?? undefined} hint={asset?.date ? `Filled in from your recorded price of ${asset.date}.` : "Copy it from a source you trust."} />
        <Input label={`Fee (${currency})`} name="fee" type="number" min={0} defaultValue={defaultFee ?? "0"} hint="Include realistic fees." />
        <Input label="Date" name="date" type="date" required max={today} defaultValue={today} />
      </div>
    </FormDialog>
  );
}
