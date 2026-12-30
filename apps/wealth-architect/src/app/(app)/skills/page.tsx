import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Area, DeleteButton, FormDialog, Hidden, Input, Submit } from "@/components/form";
import { Md, PageHeader, Panel, Tag } from "@/components/ui";
import { removeSkill, saveSkill, switchSkill } from "@/server/actions/skills";
import { getSkills, type Skill } from "@/server/agent/skills";
import { requireUser } from "@/server/auth";

export const metadata: Metadata = { title: "Skills" };

const Fields = ({ skill }: { skill?: Skill }) => (
  <>
    {skill && <Hidden values={{ id: skill.id }} />}
    <Input label="Name" name="name" required maxLength={80} defaultValue={skill?.name} />
    <Input label="When to use it" name="description" required maxLength={300} defaultValue={skill?.description} hint="One sentence. The agent uses it to decide whether the skill fits." />
    <Area label="Instructions" name="instructions" required rows={16} maxLength={20000} defaultValue={skill?.instructions} placeholder={"Goal: …\n\nBefore starting, you need to know:\n- …\n\nSteps\n1. …\n\nDeliver: …"} hint="Write it as you would explain the work to a new colleague. Never put passwords or keys here." />
  </>
);

export default async function SkillsPage() {
  const user = await requireUser();
  const skills = await getSkills(user.id);
  const item = (s: Skill) => (
    <li key={s.id} className="py-5 first:pt-0 last:pb-0">
      <article aria-label={s.name}>
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div className="max-w-[62ch] min-w-0 flex-1 basis-72">
            <h3 className="flex flex-wrap items-center gap-2 font-semibold [overflow-wrap:anywhere]">{s.name}{s.changed && <Tag>Changed by you</Tag>}{!s.enabled && <Tag>Off</Tag>}</h3>
            <p className="mt-1 text-sm text-soft [overflow-wrap:anywhere]">{s.description}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {s.enabled && <Link className="btn" href={`/agent?skill=${s.id}`}>Use</Link>}
            <FormDialog button="Edit" title={`Edit "${s.name}"`} action={saveSkill} wide><Fields skill={s} /></FormDialog>
            <ActionForm action={switchSkill} quiet className=""><Hidden values={{ id: s.id, enabled: String(!s.enabled) }} /><Submit className="btn btn-quiet">{s.enabled ? "Switch off" : "Switch on"}</Submit></ActionForm>
            {s.changed && <FormDialog button="Restore original" className="btn btn-quiet" title="Restore the original?" submit="Restore original" action={removeSkill}><Hidden values={{ id: s.id }} /><p className="text-sm text-soft">Your changes to this skill are lost.</p></FormDialog>}
            {!s.starter && <DeleteButton action={removeSkill} values={{ id: s.id }} what={`"${s.name}"`} />}
          </div>
        </div>
        <details className="mt-3 text-sm"><summary className="text-soft">Read the instructions</summary><div className="mt-3 rounded-[4px] bg-navy p-4"><Md>{s.instructions}</Md></div></details>
      </article>
    </li>
  );
  const own = skills.filter((s) => !s.starter);
  return (
    <>
      <PageHeader title="Skills" intro="Instructions the agent follows for one kind of work. It opens a fitting skill by itself, or you choose one in the conversation.">
        <FormDialog button="New skill" className="btn btn-main" title="New skill" action={saveSkill} submit="Add skill" wide><Fields /></FormDialog>
      </PageHeader>
      <div className="space-y-5">
        <Panel title="Ready to use" note="Change them so that they fit your business. The original can always be restored."><ul className="divide-y divide-line">{skills.filter((s) => s.starter).map(item)}</ul></Panel>
        <Panel title="Your own">{own.length ? <ul className="divide-y divide-line">{own.map(item)}</ul> : <p className="max-w-[60ch] text-sm text-soft">Do you explain the same work to the agent again and again? Write it down once as a skill.</p>}</Panel>
      </div>
    </>
  );
}
