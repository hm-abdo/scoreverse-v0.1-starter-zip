export type DocField = { id: string; label: string; type?: "text" | "area" | "number"; hint?: string; min?: number; max?: number };
export type DocKind = { id: string; name: string; plural: string; purpose: string; single?: boolean; fields: DocField[] };

const score = (id: string, label: string, hint: string): DocField => ({ id, label, type: "number", hint, min: 1, max: 5 });
const area = (id: string, label: string, hint?: string): DocField => ({ id, label, type: "area", hint });

/** Research and strategy documents of a business. The forms, storage and pages are generated from this list. */
export const DOC_KINDS: DocKind[] = [
  {
    id: "niche", name: "Niche research", plural: "Niche research", purpose: "Score niches on the same five criteria, with evidence.",
    fields: [
      score("pain", "Pain or passion (1–5)", "How much do they care?"),
      score("money", "Purchasing power (1–5)", "Do they pay for this today?"),
      score("reach", "Reach (1–5)", "Can you find them cheaply?"),
      score("competition", "Room to compete (1–5)", "5 = demand is proven and there is still a gap."),
      score("advantage", "Your advantage (1–5)", "Knowledge, access, language."),
      area("evidence", "Evidence", "Facts, each with its source."),
      area("assumptions", "Assumptions to test", "What you believe but have not verified."),
    ],
  },
  {
    id: "competitor", name: "Competitor", plural: "Competitors", purpose: "Know the real alternatives, including doing nothing.",
    fields: [
      { id: "offer", label: "Offer" }, { id: "price", label: "Price", hint: "With the date you checked it." }, { id: "url", label: "Website" },
      area("strengths", "Strengths"), area("weaknesses", "Weaknesses", "Three-star reviews are a good source."), area("difference", "How you differ"),
    ],
  },
  {
    id: "persona", name: "Customer persona", plural: "Customer personas", purpose: "Describe one real kind of customer, based on interviews.",
    fields: [
      { id: "role", label: "Role and situation" }, area("goals", "What they want"), area("pains", "What frustrates them", "In their own words."),
      area("today", "What they do today"), area("objections", "Why they would hesitate"), { id: "channels", label: "Where to reach them" }, { id: "basis", label: "Based on", hint: "For example: 6 interviews in March." },
    ],
  },
  {
    id: "canvas", name: "Business model canvas", plural: "Business model canvas", purpose: "The whole business on one page.", single: true,
    fields: [
      area("partners", "Key partners"), area("activities", "Key activities"), area("resources", "Key resources"), area("value", "Value proposition"),
      area("relationships", "Customer relationships"), area("channels", "Channels"), area("segments", "Customer segments"), area("costs", "Cost structure"), area("revenue", "Revenue streams"),
    ],
  },
  {
    id: "marketing", name: "Marketing strategy", plural: "Marketing strategy", purpose: "One audience, one message, one channel, one number.", single: true,
    fields: [
      area("audience", "Audience"), area("positioning", "Positioning", "For [who], [product] is the [category] that [difference], unlike [alternative]."), area("message", "Main message and proof"),
      { id: "channel", label: "Main channel for the next 30 days" }, area("actions", "Weekly actions"), { id: "budget", label: "Monthly budget", type: "number" }, { id: "measure", label: "Measure and pass mark" }, area("rules", "Consent and legal checks"),
    ],
  },
  {
    id: "projection", name: "Revenue projection", plural: "Revenue projection", purpose: "See what your assumptions lead to over 24 months.",
    fields: [
      { id: "startCustomers", label: "Customers today", type: "number" }, { id: "newPerMonth", label: "New customers in month 1", type: "number" }, { id: "growth", label: "Growth in new customers (% a month)", type: "number", min: -100, max: 100 },
      { id: "churn", label: "Customers lost (% a month)", type: "number", max: 100 }, { id: "revenuePerCustomer", label: "Revenue per customer a month", type: "number" }, { id: "costPerCustomer", label: "Cost to serve a customer a month", type: "number" },
      { id: "fixedCosts", label: "Fixed costs a month", type: "number" }, { id: "acquisitionCost", label: "Cost to win a customer", type: "number" },
    ],
  },
  {
    id: "pricing", name: "Pricing", plural: "Pricing", purpose: "Frame a price between your cost and the customer's value.",
    fields: [
      { id: "hours", label: "Hours of work", type: "number" }, { id: "hourlyCost", label: "Cost of one hour", type: "number" }, { id: "otherCosts", label: "Other costs", type: "number" },
      { id: "margin", label: "Target margin (%)", type: "number", max: 99 }, { id: "monthlyValue", label: "Value to the customer a month", type: "number", hint: "Hours saved × their cost, or extra profit." },
    ],
  },
  {
    id: "funnel", name: "Sales funnel", plural: "Sales funnels", purpose: "Find where people leave.",
    fields: [
      ...[["Visitors", "Leads"], ["Conversations", "Offers"]].flat().map((name, i) => [{ id: `name${i + 1}`, label: `Step ${i + 1} name`, hint: `For example: ${name}` }, { id: `count${i + 1}`, label: `Step ${i + 1} people`, type: "number" as const }]).flat(),
      { id: "name5", label: "Step 5 name", hint: "For example: Customers" }, { id: "count5", label: "Step 5 people", type: "number" },
      { id: "spend", label: "Marketing spend", type: "number" }, { id: "orderValue", label: "Average order value", type: "number" }, { id: "basis", label: "Figures are", hint: "Real for a period, or an estimate." },
    ],
  },
];
export const findDocKind = (id: string) => DOC_KINDS.find((k) => k.id === id);

export const BUSINESS_MODELS = ["Automation service", "Consulting", "Copywriting or marketing service", "Agency", "Online store", "Digital product", "Membership", "Affiliate", "SaaS", "Other"];

/* Idea generator: real customer problems crossed with ways to deliver a solution. Works without AI. */
export const CUSTOMERS: { name: string; problems: string[] }[] = [
  { name: "Dental and medical clinics", problems: ["patients who miss appointments", "phone calls that nobody answers at busy times", "follow-up after treatment that is done by memory"] },
  { name: "Riads and small hotels", problems: ["the same guest questions in four languages", "direct bookings lost to platforms with high commission", "few guests who leave a review"] },
  { name: "Restaurants and cafés", problems: ["orders arriving on several channels at once", "no list of regular customers", "stock and waste that are guessed"] },
  { name: "Real estate agencies", problems: ["leads that are called back too late", "listings rewritten by hand for each site", "visits with people who cannot buy"] },
  { name: "Private schools and training centres", problems: ["enrolment requests lost in WhatsApp", "payment reminders sent one by one", "parents who ask for the same information"] },
  { name: "Online stores with cash on delivery", problems: ["refused parcels", "order confirmation by manual phone calls", "advertising results that are not linked to profit"] },
  { name: "Accountants", problems: ["clients who send documents late", "invoices typed in by hand", "answers to recurring questions written again each time"] },
  { name: "Craft makers and cooperatives", problems: ["no way to sell abroad directly", "product descriptions only in one language", "prices set without knowing the cost"] },
  { name: "Building and repair companies", problems: ["quotes that take days", "no overview of the progress on site", "unpaid invoices that are forgotten"] },
  { name: "Freelancers", problems: ["irregular income", "proposals written from zero every time", "clients who pay late"] },
];
export const SOLUTIONS: { model: string; pillar: string; offer: string; test: string }[] = [
  { model: "Automation service", pillar: "ai", offer: "Set up an automated workflow and maintain it for a monthly fee", test: "Do the process by hand for one customer for a week and measure the time or money saved." },
  { model: "Consulting", pillar: "ai", offer: "Sell a fixed-price audit that ends with a costed action plan", test: "Offer three paid audits at a starter price and see whether anyone buys." },
  { model: "Copywriting or marketing service", pillar: "sales", offer: "Write and run a message sequence that addresses it", test: "Write the first five messages for one business and compare replies with its current ones." },
  { model: "Digital product", pillar: "business", offer: "Package a template with a short guide", test: "Show a sketch to ten people and ask them to pre-order." },
  { model: "SaaS", pillar: "business", offer: "Build a small tool that does only this job", test: "Find three businesses that agree to pay for a pilot before you write code." },
  { model: "Membership", pillar: "business", offer: "Run a paid group with a weekly working session", test: "Run a four-week paid group with five people." },
];
