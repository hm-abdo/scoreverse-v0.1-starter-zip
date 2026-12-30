# Wealth Architect 2036

*From skills to income. From income to assets. From assets to financial freedom.*

A private web app to learn five capabilities, run projects and businesses, practise investing with simulated money, and follow your real finances from 2026 to 2036.

| Section | What it does |
| --- | --- |
| Dashboard | Phase, study time, mastery, projects, income, net worth, goals, tasks and monthly objectives |
| Roadmap | Four phases with milestones you can prove |
| Learning | 74 lessons with objectives and exercises, 18 quizzes, notes, study log, internal certificates |
| Mentor | Recommended next lesson, knowledge gaps and weekly plan without AI; conversations with an Anthropic API key |
| Projects | Objectives, deadlines, tasks, notes, files, results and profit per hour |
| Business lab | Idea generator, niches, competitors, personas, canvas, marketing, projections, pricing, funnels, results |
| Agent | Carries out work you describe: plans, projects, tasks, automations and emails. Waits for your approval before anything is sent, switched on, overwritten or recorded as money |
| Skills | Instructions the agent follows for one kind of work. Eleven are included; change them or add your own |
| Automations | Visual editor that connects steps, runs them by hand, by web request or on a schedule, and records every run |
| Investments | Casablanca and crypto, kept apart: watchlists, simulated portfolios, risk checks, journal, company ratios, dividends, strategy tests, regulation log |
| Finances | Income, expenses, savings, assets, debts, net worth, targets, goals, CSV import and export |
| Performance | Consistency, skills, revenue, simulated results and progress towards financial independence |

This is education, not financial, legal or tax advice.

## Run it on your computer

You need Node.js 22 or later.

```bash
cd apps/wealth-architect
npm install
npm run dev
```

Open http://localhost:3000 and create your account. No other setup is needed: records are kept in an embedded PostgreSQL database in `.data/pg`. Sign-up closes after the first account.

For everyday use, `npm run build` followed by `npm start` is faster. Browsers accept the secure sign-in cookie on `localhost`. To use the app over plain `http` from another device on your home network, set `INSECURE_COOKIES=true`; never do this on the internet.

## Settings

Copy `.env.example` to `.env.local`. Everything is optional for local use.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL or Supabase connection string. Empty means the embedded database. |
| `ANTHROPIC_API_KEY` | Turns on mentor conversations. Create a key at https://platform.claude.com. |
| `ANTHROPIC_MODEL` | Another model than the default `claude-opus-5-6`. |
| `ALLOW_SIGNUPS` | `true` lets more people create accounts. They would all use your AI key, at your cost. |
| `INSECURE_COOKIES` | `true` only for plain `http` on your own network. |
| `APP_TIMEZONE` | Decides what "today" is. Default `Africa/Casablanca`. |
| `COINGECKO_API_KEY` | Optional demo key for downloading BTC and ETH prices. |
| `ENCRYPTION_KEY` | Encrypts keys saved for automations. Required for them with `DATABASE_URL`; create one with `openssl rand -hex 32`. |
| `SMTP_URL`, `MAIL_FROM` | Mail server and sender for automation emails. |
| `CRON_SECRET` | Protects the address that starts scheduled automations on Vercel. |
| `AUTOMATION_ALLOW_PRIVATE_HOSTS` | `true` lets automations call your own network. Leave empty on the internet. |

All of these stay on the server. Never commit `.env.local` or give a variable the `NEXT_PUBLIC_` prefix.

### Automations

- **Starts:** by hand, a web request to a secret address, or a schedule.
- **Steps:** ask AI, call a web service, send an email, create a task, read your records, yes or no, repeat for each, prepare values. Later steps use earlier results as `{{ai.score}}` or `{{trigger.body.name}}`.
- **What leaves the app:** only what you put into an AI, email or web service step. *Read my records* can include this month's financial totals, so check where a later step sends them.
- **Web request address:** anyone who knows it can start the automation, at your cost for AI and email. Each automation has a limit of runs per 24 hours, and you can create a new address at any time.
- **Text from strangers** is given to the AI as information, not as instructions. That lowers the risk of manipulation but does not remove it, so approve important messages yourself.
- **Saved keys** are encrypted, never shown again, removed from recorded results, and only sent to the host you entered. Backups leave them out. If `ENCRYPTION_KEY` or `.data/pg.key` is lost, save the keys again.
- **Failures:** a failed run that you did not start yourself leaves a task on your dashboard. A run interrupted by a restart is marked as failed and not repeated, so emails are not sent twice.
- **Limits:** 60 steps per automation, 300 steps and about four minutes per run, 100 items per list, 256 KB per web request.
- With `ALLOW_SIGNUPS=true`, other accounts can send emails from your address and use your AI key.

### Agent

- Needs `ANTHROPIC_API_KEY`, and the email settings for sending. It uses more tokens than the mentor, because each action is another request.
- **Without asking:** reads tasks, projects, study time and automations; adds tasks, projects and notes; marks a task as done; creates automations, always switched off.
- **Only after you approve:** sends email, reads financial totals, records income or expenses, changes, switches or runs an automation. You see the full content, and exactly that is carried out.
- **It cannot** delete anything, see saved keys, browse the web, or change the app itself.
- The automation step *Give to the agent* starts it by itself. There it only reads and adds tasks alone; everything else waits for you, because the text can come from strangers. You find a task on the dashboard when it needs a decision.
- An action interrupted by a restart is reported as uncertain and not repeated. After restoring a backup, nothing that was waiting is carried out.

### Skills

- Included: sales message or offer, week of social media posts, video script, client proposal, customer reply in French, Arabic or Darija, first client, AI visibility check, automation design, n8n workflow, investment check, and weekly review. Their originals are in `src/content/skills.ts`.
- With each message the agent gets the names and descriptions of the skills that are on. It opens the full instructions only when a skill fits or when you choose it. This also works for *Give to the agent* in automations.
- The same skills for Claude itself are in `claude-plugin/`, with one more about this project. After changing `src/content/skills.ts`, run `npm run skills`.
- A skill cannot give the agent new permissions. Approvals stay the same.
- Do not write passwords or keys into a skill: its text is sent to Anthropic and included in backups.

### AI mentor

- Sent to Anthropic: your messages, learning progress, wrong quiz answers, project titles and statuses, and the notes of a project you select. Financial records, simulated portfolios and your email address are not sent.
- The default model needs 30-day data retention at Anthropic. If your organisation uses zero data retention, choose another model with `ANTHROPIC_MODEL`.
- If the model's safety filter declines a request, Anthropic answers with another suitable model. This is only active with the default model.
- Each message is billed to your API account. Set a spending limit there.

## Put it online

The steps are the same everywhere: create the database, create the tables, deploy, then **create your account immediately**, because the first visitor who signs up becomes the owner.

### Supabase and Vercel

1. Create a Supabase project. Under **Connect**, copy the **transaction pooler** connection string and insert your database password.
2. Put it in `.env.local` as `DATABASE_URL`, then create the tables:
   ```bash
   npm run db:migrate
   ```
3. In Vercel, import the repository and set **Root Directory** to `apps/wealth-architect`.
4. Add `DATABASE_URL` and, if you want the mentor, `ANTHROPIC_API_KEY` as environment variables. Choose a function region near the database.
5. Deploy, open the site and create your account.

Scheduled automations need a clock from outside, because Vercel has no permanent server. Set `CRON_SECRET` and let a cron service call this address every few minutes:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://your-site.example/api/automations/tick
```

Vercel Cron sends this header by itself; its free plan may allow only one call per day. Automations then start at the first call after their time. Runs also have to fit within your plan's function duration.

Good to know:

- Supabase provides the database only; the app has its own sign-in. Row-level security is on for every table with no policies, so Supabase's public API cannot read your records. The connection must use the role that ran the migration (`postgres` by default).
- Vercel limits a request to about 4.5 MB, so larger project files and backups cannot be uploaded there, although the app accepts up to 10 MB per file elsewhere.
- Free plans have limits and may pause an unused database. Check the current terms.

### Your own server

Use PostgreSQL, or the embedded database if the disk is persistent and only one copy of the app runs.

```bash
npm ci
npm run db:migrate        # only with DATABASE_URL
npm run build
npm start -- -H 127.0.0.1 -p 3000
```

Scheduled automations work without extra setup: the app looks for them every 15 seconds.

Keep it running with a service manager such as systemd, and put a web server with HTTPS in front. It must pass on the original `Host` header. With Caddy this is enough:

```
wealth.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

### Updating

Download a backup, get the new code, then run `npm ci`, `npm run db:migrate` and `npm run build`, and restart. The embedded database updates itself when the app starts.

## Backups

- **In the app:** Settings, *Download backup*. The file contains all your records, project files and conversations, but not your password, the keys saved for automations or their run histories. Restored automations are switched off, and web requests keep their old address. It is not encrypted, so store it safely. Restoring replaces everything in the account, or changes nothing if the file is damaged.
- **Whole database:** `pg_dump "$DATABASE_URL" > backup.sql`, or copy `.data` while the app is stopped. It contains the key file for saved keys.
- Backups are not made automatically. Once a month is a reasonable habit, plus once before each update.

**Forgotten password:** there is no reset by email. On the server, run `npm run password:reset -- you@example.com`. Stop the app first if you use the embedded database.

## Where figures come from

- Real money in Finances is what you entered or imported. Each line says which.
- Prices, company figures and dividends always carry a date and the source you gave. The app contains none and has no live feed. *Download from CoinGecko* fetches daily closing prices for BTC and ETH when you press it.
- Simulated portfolios are stored separately, hatched on screen and never added to net worth.
- The list of Casablanca companies is a starting point without figures. Confirm each ticker on casablanca-bourse.com.
- Lessons on tax, trading rules and crypto law were written in December 2026 from press and legal commentary. They name what is uncertain; confirm with the DGI, AMMC, Office des Changes and Bank Al-Maghrib.

## How it is built

Next.js (App Router), React, TypeScript, Tailwind CSS, Drizzle with PostgreSQL, Recharts, React Flow, Nodemailer and the Anthropic SDK.

```
src/content/      curriculum, roadmap, company list, regulation notes, business tool forms
src/lib/          calculations without side effects, with unit tests
src/db/           schema and connection
src/server/       sign-in, data access, server actions, backup, mentor, automation engine, agent
src/components/   shared interface parts
src/app/          pages and API routes
drizzle/          database migrations
e2e/              browser test
```

Every action and page checks the session and filters by account. Passwords are hashed with scrypt; sessions are stored as hashes. Edit lessons in `src/content/pillars/`. After changing `src/db/schema.ts`, run `npm run db:generate`.

## Tests

```bash
npm run typecheck
npm test
npm run build && npm run test:e2e
```

The browser test uses a throwaway database and local stand-ins for Anthropic, CoinGecko and a mail server, so it costs nothing. It needs Chromium once: `npx playwright install chromium`. To test against a real server, set `E2E_DATABASE_URL` to an empty database.
