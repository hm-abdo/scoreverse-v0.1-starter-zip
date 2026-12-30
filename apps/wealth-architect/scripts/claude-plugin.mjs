// Writes the app's starter skills as skills for Claude, so that both use the same text.
import { mkdirSync, writeFileSync } from "node:fs";
import { STARTER_SKILLS } from "../src/content/skills.ts";

const root = new URL("../claude-plugin/skills/", import.meta.url);
for (const s of STARTER_SKILLS) {
  const dir = new URL(`${s.id}/`, root);
  mkdirSync(dir, { recursive: true });
  writeFileSync(new URL("SKILL.md", dir), `---
name: ${s.id}
description: ${JSON.stringify(`${s.description} Use it whenever the user asks for this kind of work, in any language, even without naming the skill.`)}
---

# ${s.name}

"Records" and "projects" below mean what the user has shared: this conversation, attached files and connected tools. If you have no tool to create tasks or save notes, list them in the answer. Never send, publish or switch on anything without the user's clear approval.

${s.instructions}
`);
}
console.log(`${STARTER_SKILLS.length} skills written to claude-plugin/skills.`);
