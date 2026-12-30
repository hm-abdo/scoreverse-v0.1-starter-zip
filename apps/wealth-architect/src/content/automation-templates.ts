import { defaults, stepType, type Graph } from "@/lib/automation";

type Draft = [id: string, type: string, name: string, x: number, y: number, config?: Record<string, string>];
const build = (steps: Draft[], links: string[]): Graph => ({
  nodes: steps.map(([id, type, name, x, y, config]) => ({ id, type, name, x, y, key: stepType(type)!.group === "trigger" ? "trigger" : id, config: { ...defaults(type), ...config } })),
  edges: links.map((l) => { const [from = "", to = ""] = l.split(">"); const [id = "", out = "next"] = from.split(":"); return { from: id, out, to }; }),
});

export type AutomationTemplate = { id: string; name: string; description: string; needs: string; graph: Graph };
export const AUTOMATION_TEMPLATES: AutomationTemplate[] = [
  {
    id: "lead", name: "Lead follow-up", needs: "Needs an AI key and email",
    description: "A form sends a new lead. AI scores it and drafts a reply. Good leads become a task and an email to you, so you approve every answer.",
    graph: build([
      ["start", "webhook", "New lead arrives", 0, 120],
      ["ai", "ai", "Score the lead", 250, 120, { instructions: "You help a small business that sells AI automation services. Judge how likely this person is to become a paying customer. Write a short, friendly reply in the language of the message. Do not promise prices or dates.", input: "{{trigger.body}}", fields: "score: number, 0 to 100\nsummary: text, the request in one sentence\nreply: text, a draft answer" }],
      ["condition", "condition", "Is it a good lead?", 500, 120, { left: "{{ai.score}}", operator: "greater", right: "59" }],
      ["task", "task", "Plan the call", 750, 0, { title: "Call {{trigger.body.name}}: {{ai.summary}}", days: "1" }],
      ["email", "email", "Send me the draft", 1000, 0, { subject: "New lead: {{trigger.body.name}} ({{ai.score}}/100)", body: "{{ai.summary}}\n\nFrom: {{trigger.body.name}}, {{trigger.body.email}}\n\nDraft reply:\n{{ai.reply}}" }],
      ["task2", "task", "Look at it later", 750, 240, { title: "Check a weaker lead: {{trigger.body.name}}", days: "7" }],
    ], ["start>ai", "ai>condition", "condition:yes>task", "task>email", "condition:no>task2"]),
  },
  {
    id: "reply", name: "Reply to a request", needs: "Needs an AI key and email",
    description: "A form sends a request. The agent writes the answer to that person, and you approve it before it is sent.",
    graph: build([
      ["start", "webhook", "New request arrives", 0, 60],
      ["agent", "agent", "Prepare the reply", 250, 60, { instructions: "Write a short, friendly answer to this person in the language of their message and prepare it as an email to the address they gave. Do not promise prices or dates. If something important is missing, ask for it in the email. If it is advertising or nonsense, do nothing.", input: "{{trigger.body}}" }],
    ], ["start>agent"]),
  },
  {
    id: "report", name: "Weekly review", needs: "Needs an AI key and email",
    description: "Every Monday, AI reads your open tasks, projects and study time and emails you three priorities.",
    graph: build([
      ["start", "schedule", "Monday morning", 0, 60, { every: "week", weekday: "1", time: "08:00" }],
      ["records", "records", "Open tasks", 250, 60, { what: "tasks" }],
      ["records2", "records", "Active projects", 500, 60, { what: "projects" }],
      ["records3", "records", "Study time", 750, 60, { what: "learning" }],
      ["ai", "ai", "Write the review", 1000, 60, { instructions: "Write a weekly review of at most 200 words in plain text. Say what is overdue, then name the three most important things for this week and why. Use only the information given.", input: "Date: {{today}}\nOpen tasks: {{records.list}}\nProjects: {{records2.list}}\nStudy in the last seven days: {{records3.list}}" }],
      ["email", "email", "Email it to me", 1250, 60, { subject: "Weekly review, {{today}}", body: "{{ai.text}}" }],
    ], ["start>records", "records>records2", "records2>records3", "records3>ai", "ai>email"]),
  },
  {
    id: "monitor", name: "Website check", needs: "Works without any key",
    description: "Opens a client's website every 30 minutes. When it does not answer, you find a task on your dashboard.",
    graph: build([
      ["start", "schedule", "Every 30 minutes", 0, 60, { every: "minutes", minutes: "30" }],
      ["http", "http", "Open the website", 250, 60, { url: "https://example.com/" }],
    ], ["start>http"]),
  },
  {
    id: "onboarding", name: "New client checklist", needs: "Works without any key",
    description: "Creates the same set of tasks for every new client, so that nothing is forgotten.",
    graph: build([
      ["start", "manual", "New client signed", 0, 60, { sample: '{\n  "client": "Client name"\n}' }],
      ["each", "each", "For each point", 250, 60, { list: "Send the contract\nCollect access and logins\nHold the kick-off call\nAgree how success is measured\nPlan the first weekly update" }],
      ["task", "task", "Add the task", 500, 60, { title: "{{trigger.body.client}}: {{item}}", days: "3" }],
    ], ["start>each", "each:item>task"]),
  },
];
export const BLANK: Graph = { nodes: [{ id: "start", type: "manual", key: "trigger", name: "Start by hand", x: 0, y: 60, config: defaults("manual") }], edges: [] };
