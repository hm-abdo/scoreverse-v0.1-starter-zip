export type Phase = { id: string; name: string; from: number; to: number; focus: string; milestones: { id: string; text: string }[] };

export const PHASES: Phase[] = [
  {
    id: "foundation", name: "Foundation", from: 2026, to: 2027, focus: "Learn valuable skills and win the first paying clients.",
    milestones: [
      { id: "p1-ai", text: "Complete the AI + Automation curriculum" },
      { id: "p1-sales", text: "Complete the communication and sales curriculum" },
      { id: "p1-projects", text: "Finish five practical projects" },
      { id: "p1-finance", text: "Track income, expenses and net worth for six months in a row" },
      { id: "p1-clients", text: "Win three paying clients" },
      { id: "p1-bvc", text: "Analyse five companies listed in Casablanca" },
      { id: "p1-crypto", text: "Complete 30 simulated crypto trades with a journal" },
    ],
  },
  {
    id: "creation", name: "Business creation", from: 2028, to: 2030, focus: "Turn skills into businesses with recurring income.",
    milestones: [
      { id: "p2-agency", text: "Launch an AI automation service with maintenance contracts" },
      { id: "p2-online", text: "Run an online business for twelve months" },
      { id: "p2-product", text: "Sell a digital product to 100 customers" },
      { id: "p2-funnel", text: "Operate a measured sales funnel" },
      { id: "p2-recurring", text: "Cover personal expenses with recurring income for three months" },
      { id: "p2-invest", text: "Follow a written investment policy for a full year" },
    ],
  },
  {
    id: "scaling", name: "Scaling", from: 2031, to: 2033, focus: "Multiply what works and diversify.",
    milestones: [
      { id: "p3-team", text: "Lead a team that delivers without your daily work" },
      { id: "p3-saas", text: "Operate a SaaS product with recurring customers" },
      { id: "p3-streams", text: "Own three independent revenue streams" },
      { id: "p3-diversify", text: "Hold assets in at least three categories" },
      { id: "p3-leadership", text: "Document the main processes of the business" },
    ],
  },
  {
    id: "consolidation", name: "Wealth consolidation", from: 2034, to: 2036, focus: "Protect capital and create freedom.",
    milestones: [
      { id: "p4-sustain", text: "Run businesses that stay profitable for a full year with limited involvement" },
      { id: "p4-recurring", text: "Earn most revenue from recurring sources" },
      { id: "p4-capital", text: "Apply a written capital allocation plan" },
      { id: "p4-protect", text: "Put insurance, legal structure and succession in order" },
      { id: "p4-independence", text: "Reach your financial independence target" },
    ],
  },
];

export const FIRST_YEAR = 2026;
export const LAST_YEAR = 2036;
export function currentPhase(day: string): Phase {
  const year = Number(day.slice(0, 4));
  return PHASES.find((p) => year <= p.to) ?? PHASES[PHASES.length - 1]!;
}
