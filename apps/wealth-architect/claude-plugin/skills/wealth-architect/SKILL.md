---
name: wealth-architect
description: "Background, decisions and working rules of the Wealth Architect 2036 app and ten-year plan. Use it whenever the user mentions Wealth Architect, their 2026-2036 roadmap or five pillars, or asks to change, fix, extend, run or put online this app, its automations, agent or skills."
---

# Wealth Architect 2036

A private web app for one person: learning, projects, business tools, automations, an AI agent, practice investing and personal finances. Its idea: learn valuable skills, build valuable systems, generate income, acquire productive assets, protect capital, create freedom.

## The plan

| Pillar | Share of learning time |
|---|---|
| AI and automation | 40% |
| Communication, copywriting and sales | 25% |
| Digital business models | 20% |
| Bourse de Casablanca | 10% |
| Cryptocurrency and trading | 5% |

These shares can be changed. They divide learning time, never money.

1. 2026–2027 Foundation: skills, projects, first paying clients, practice investing only
2. 2028–2030 Business creation: automation service, digital products, recurring income
3. 2031–2033 Scaling: SaaS, several sources of income, leadership
4. 2034–2036 Consolidation: lasting businesses and investments, financial independence

## Rules the user set

- Never invent market data, and never show delayed data as live. Every financial figure has a source or is marked as entered by hand or simulated.
- Simulated values never mix with real balances.
- Education is not financial advice. No guaranteed profits, no encouragement of leverage, always risk warnings.
- Include Moroccan rules, and never assume a platform is authorised for Moroccan residents.
- No API keys in browser code. Protect personal and financial data. Backups and export must work.
- Core features work without an AI key.
- No unfinished placeholder pages. Function before decoration. Build one module, test it, then the next.
- Look: dark navy, restrained emerald, calm and professional.

## Decisions already made

- Automations are the app's own system, not n8n. n8n is for clients who need it.
- The agent works inside the app. It may read, add tasks, projects and notes, and create automations switched off. Sending email, reading finances, recording money, and changing, switching or running an automation wait for approval.
- When an automation starts the agent, it only reads and adds tasks alone, because the text can come from strangers.
- Skills guide the agent but never give it new permissions.
- First client: lead with prepared replies to new requests that a person approves. The AI visibility check (B2AI) is a free door opener, not the main offer. Estate agencies were suggested as the first type of client; the user has not confirmed this.
- For hosting, a small server was recommended over Vercel, because schedules run there without extra setup.

## Working on the code

The app is in `apps/wealth-architect` of the user's repository. Another app lives in the same repository: leave it alone. Look at the current code and README first, because this page can be out of date.

- Next.js, React, TypeScript, Tailwind, Drizzle. Embedded database by default, PostgreSQL or Supabase through `DATABASE_URL`.
- Every table has row-level security and belongs in `src/server/backup.ts`. After a change to `src/db/schema.ts`, create a migration with `npx drizzle-kit generate --name …`.
- Run the type check, `npm test`, and the browser tests in `e2e/` before saying that something works. Test on both databases if the schema changed.
- After changing `src/content/skills.ts`, run `npm run skills`.
- Say plainly what was tested only against stand-ins.

## State at the end of December 2026

- Not yet tried with a real AI key, a real mailbox, live crypto prices, Supabase or Vercel. Ask whether this has changed.
- Suggested order: start using it, connect AI and email, put it online, win one paying client, then build more.
- Ideas not built: WhatsApp step, form builder, automatic backups.
- When the app goes online, the user must create their account immediately, because the first person to sign up becomes the owner.

## Answering

The user writes in English mixed with French, often briefly. Answer in simple words, and end with one clear recommendation or next step.
