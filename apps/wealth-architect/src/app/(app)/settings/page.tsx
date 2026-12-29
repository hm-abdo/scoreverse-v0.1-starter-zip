import type { Metadata } from "next";
import { AllocationForm } from "@/components/allocation-form";
import { ActionForm, Input, Submit } from "@/components/form";
import { Restore } from "@/components/restore";
import { PageHeader, Panel } from "@/components/ui";
import { PILLAR_COLORS, PILLARS } from "@/content";
import { changePassword, saveFinanceSettings } from "@/server/actions/account";
import { requireUser } from "@/server/auth";
import { getSettings } from "@/server/data";
import { DEFAULT_MODEL, mentorEnabled } from "@/server/mentor";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  const settings = await getSettings(user.id);
  return (
    <>
      <PageHeader title="Settings" intro={`Signed in as ${user.email}`} />
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Panel title="Learning plan" note="How you divide your study time. This is not an allocation of money."><AllocationForm weeklyHours={settings.weeklyHours} pillars={PILLARS.map((p) => ({ id: p.id, name: p.name, color: PILLAR_COLORS[p.id], share: settings.allocation[p.id] ?? 0 }))} /></Panel>
        <div className="space-y-5">
          <Panel title="Money and financial independence">
            <div id="independence" className="scroll-mt-20">
              <ActionForm action={saveFinanceSettings}>
                <Input label="Currency" name="currency" required maxLength={3} minLength={3} defaultValue={settings.currency} hint="Changes the label only. Amounts are not converted." className="max-w-48" />
                <Input label="Monthly spending you want to cover" name="fiMonthlySpending" type="number" min={0} required defaultValue={settings.fiMonthlySpending} />
                <Input label="Yearly withdrawal rate (%)" name="withdrawalRate" type="number" min={0.5} max={20} required defaultValue={settings.withdrawalRate} hint="The share of capital you would spend each year. A lower rate is more cautious. Studies often discuss 3–4%, mostly based on US history." />
                <Submit>Save financial settings</Submit>
              </ActionForm>
            </div>
          </Panel>
          <Panel title="Backup and export" note="A backup contains all your records, files, automations and mentor conversations, but not your password, saved keys or run histories. Restored automations are switched off. It is not encrypted, so store it in a safe place.">
            <div className="mb-5 flex flex-wrap gap-2">
              <a className="btn btn-main" href="/api/backup" download>Download backup</a>
              {[["transactions", "Financial entries"], ["study", "Study log"], ["trades", "Simulated trades"], ["journal", "Journal"]].map(([id, label]) => <a key={id} className="btn" href={`/api/export?what=${id}`} download>{label} (CSV)</a>)}
            </div>
            <Restore />
          </Panel>
          <Panel title="AI mentor"><p className="text-sm text-soft">{mentorEnabled() ? `Connected. Model: ${process.env.ANTHROPIC_MODEL || DEFAULT_MODEL}. The key is stored on the server and never sent to the browser.` : "Not connected. Set ANTHROPIC_API_KEY on the server and restart the app. Everything else works without it."}</p></Panel>
          <Panel title="Password">
            <ActionForm action={changePassword} reset>
              <Input label="Current password" name="current" type="password" autoComplete="current-password" required />
              <Input label="New password" name="password" type="password" autoComplete="new-password" minLength={10} required hint="At least 10 characters." />
              <Submit>Change password</Submit>
            </ActionForm>
          </Panel>
        </div>
      </div>
    </>
  );
}
