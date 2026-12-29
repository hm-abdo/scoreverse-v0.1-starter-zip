import { q, type Pillar } from "../types";

export const sales: Pillar = {
  id: "sales",
  name: "Communication, Copywriting & Sales",
  short: "Sales",
  objective: "Communicate, persuade, negotiate and sell with skill and honesty.",
  defaultShare: 25,
  modules: [
    {
      id: "sales-copy",
      title: "Copywriting foundations",
      level: "Beginner",
      lessons: [
        {
          id: "sales-fundamentals",
          title: "Copywriting fundamentals",
          minutes: 45,
          objectives: ["Turn five product features into customer benefits", "Write ten headlines for one offer and choose one with a reason"],
          body: `Copywriting is selling in writing. Most of the work happens before you write.

### Research beats inspiration
Collect the customer's own words from reviews, messages and calls. The best line is often one a customer already said.

### From feature to benefit
Ask "so what?" until you reach something the customer feels.
- *Feature*: automatic reminders.
- *So what?* Patients do not forget appointments.
- *So what?* **Fewer empty slots, more income from the same day.**

### One of each
One reader, one problem, one promise, one action. Copy that addresses everybody persuades nobody.

### Editing rules
- Specific beats grand: "reply in 5 minutes" is stronger than "lightning fast".
- Prove each claim with a number, an example, a demonstration or a named customer.
- Cut the first paragraph; the real start is often the second.
- Read it aloud. Where you stumble, rewrite.

Never invent testimonials, scarcity or results. It is dishonest, often illegal, and it destroys the trust you are selling on.`,
          exercise: "Choose a product. Collect 20 sentences written by real customers, turn five features into benefits, and write ten headlines using their words. Explain your pick.",
        },
        {
          id: "sales-frameworks",
          title: "AIDA and PAS",
          minutes: 45,
          objectives: ["Write the same offer in AIDA and in PAS", "Choose a framework from the reader's awareness of the problem"],
          body: `Frameworks give order to an argument. They do not replace having one.

### AIDA
**Attention, Interest, Desire, Action.** Suits an audience that does not know you yet.

### PAS
**Problem, Agitate, Solve.** Suits an audience that already feels the problem.

*Problem*: You answer the same WhatsApp questions every evening.
*Agitate*: Each unanswered message is a customer writing to your competitor.
*Solve*: An assistant answers in seconds and passes serious buyers to you.

"Agitate" means showing the real consequence, not frightening people with invented ones.

### Match the reader's awareness
| The reader | Start with |
|---|---|
| Does not see a problem | A story or a surprising fact |
| Feels the problem | The problem, in their words |
| Compares solutions | Why yours is different |
| Knows you | The offer |

A framework chosen for the wrong awareness level fails even when the writing is good.`,
          exercise: "Write one offer twice, 120 words each: once with AIDA for strangers, once with PAS for people who know the problem. Show both to three people and note which questions they ask.",
        },
        {
          id: "sales-psychology-consumer",
          title: "Consumer psychology",
          minutes: 45,
          objectives: ["Name five influences on a purchase decision", "Spot a manipulative use of each"],
          body: `People decide with limited time and attention, so they lean on shortcuts. Knowing them helps you remove friction. It also gives you a duty not to exploit them.

### Useful influences
- **Social proof**: we look at what similar people did. The more similar, the stronger.
- **Loss aversion**: losing 100 feels worse than gaining 100 feels good.
- **Anchoring**: the first number shapes how later numbers feel.
- **Reciprocity**: useful help creates goodwill.
- **Choice overload**: too many options can delay a decision.
- **Risk**: often the obstacle is not price but fear of regret. A guarantee answers that.

### The honesty test
Would you be comfortable if the customer knew exactly why you wrote it this way? A real deadline passes. A countdown that restarts for each visitor does not.

### In practice
List the customer's doubts in order: *Is it for me? Does it work? Can I trust them? What if it fails? Why now?* Then answer them in that order on the page.`,
          exercise: "Analyse three online stores you use. For each, find two influences at work, say whether each use is honest, and rewrite one manipulative example so that it passes the test.",
        },
        {
          id: "sales-storytelling",
          title: "Storytelling",
          minutes: 45,
          objectives: ["Tell a customer story in under 150 words", "Build a personal story bank of ten entries"],
          body: `Facts inform; stories let the listener imagine themselves in the result.

### A business story in four parts
1. **Someone like the listener** in a precise situation.
2. **A problem** with something at stake.
3. **A choice or a turning point.**
4. **A result**, with a detail that proves it.

The customer is the hero. You are the guide.

### Details carry belief
"A client saved time" is forgettable. "Every evening after closing, she copied 40 orders by hand; now she closes at seven" stays.

### Build a story bank
Note: first client, worst mistake, a lesson that cost money, a customer's turning point, why you started. Record the situation, the feeling and the point it makes. Reuse one story for different points.

### Keep it true
Ask permission before using a customer's story and change identifying details if they prefer. If a story is an illustration and not a real case, say so.`,
          exercise: "Write ten story-bank entries of three lines. Develop one into a 150-word story, tell it aloud to someone, and ask them what the point was. If they miss it, revise.",
        },
      ],
      quiz: [
        q("Which is a benefit rather than a feature?", ["256 GB of storage", "Automatic reminders", "Fewer empty appointment slots", "Built with n8n"], 2, "It names what the customer gains."),
        q("The reader already feels the problem strongly. Which framework fits first?", ["PAS", "AIDA", "Neither ever works", "A list of features"], 0, "PAS starts from the problem the reader recognises."),
        q("A countdown restarts for every visitor. This is…", ["Good urgency", "Social proof", "Reciprocity", "False scarcity"], 3, "The deadline is not real, so it deceives."),
        q("Who is the hero of a good business story?", ["The founder", "The customer", "The product", "The brand"], 1, "Listeners look for themselves in the story."),
      ],
      resources: [
        { label: "Nielsen Norman Group: writing for the web", url: "https://www.nngroup.com/topic/writing-web/" },
        { label: "Influence, by Robert Cialdini (book)", url: "https://www.influenceatwork.com/" },
      ],
    },
    {
      id: "sales-channels",
      title: "Writing for each channel",
      level: "Intermediate",
      lessons: [
        {
          id: "sales-landing",
          title: "Landing page writing",
          minutes: 60,
          objectives: ["Structure a page in seven sections", "Run a five-second test with three people"],
          body: `A landing page has one job and one action. Remove everything that serves another.

### Seven sections
1. **Headline**: the result, for whom.
2. **Support line**: how, or how fast.
3. **Action**: a button that says what happens, such as "Book a 20-minute call".
4. **Problem**, in the customer's words.
5. **Solution** in three steps.
6. **Proof**: cases, numbers, a demonstration.
7. **Objections and guarantee**, then the action again.

### Match the promise
The headline should continue the ad that brought the visitor. If the ad says "free audit" and the page says "welcome", people leave.

### The five-second test
Show the page for five seconds, then ask: what is it, who is it for, what do you do next? If two of three people cannot answer, fix the top before anything else.

### Reduce effort
Ask only for the fields you will use. Test on a phone with an average connection, because most visitors arrive that way.`,
          exercise: "Write a complete landing page for one of your offers in the seven sections. Run the five-second test with three people and rewrite the headline based on their answers.",
        },
        {
          id: "sales-email",
          title: "Email marketing",
          minutes: 60,
          objectives: ["Write a five-email welcome sequence", "Interpret opens, clicks, replies and unsubscribes"],
          body: `Your list is an audience you own. A platform cannot take it away by changing an algorithm.

### A welcome sequence
1. **Deliver** what you promised and say what comes next.
2. **Story**: why you do this.
3. **Teach** one useful thing.
4. **Proof**: a customer's result.
5. **Offer**, with one clear action.

### Write to one person
Short sentences, one idea, one link. The subject line makes a promise that the email keeps. Plain text often performs as well as heavy design.

### Read the numbers with care
Opens are unreliable because some mail apps load images automatically. Clicks, replies and sales matter more. Rising unsubscribes tell you that the promise or the frequency is wrong.

### Consent
Email only people who asked, identify yourself, and make unsubscribing easy. Check the rules of each country you write to, including Moroccan law 09-08 and the GDPR for people in the EU.`,
          exercise: "Write the five-email welcome sequence for an offer. Give each email one goal and one link, then send it to yourself and read it on your phone.",
        },
        {
          id: "sales-whatsapp",
          title: "WhatsApp marketing",
          minutes: 40,
          objectives: ["Write a conversation that qualifies a lead in five messages", "Set limits that protect the relationship"],
          body: `WhatsApp is personal space. It converts well for the same reason that abuse is punished: people read it.

### A conversation, not a broadcast
1. Thank them and use their name.
2. Ask **one** question about their need.
3. Reflect the answer back.
4. Offer the fitting option with a price or a next step.
5. Agree on a date and time.

Short messages, one question at a time. A voice note can add warmth, but put the facts in writing.

### Lists and offers
Send only to people who opted in. Segment by interest. Ask yourself whether the person would thank you for the message. One useful message a week is plenty for most businesses.

### Organise
Use a business profile, quick replies, labels and a catalogue. Move confirmed details into your CRM, because a phone is not a customer database.

### Boundaries
State your reply hours. Always offer a way to stop, and respect it the first time.`,
          exercise: "Write a qualifying conversation for your offer in the language your customers use. Role-play it with a friend who gives difficult answers, then create five quick replies from it.",
        },
        {
          id: "sales-ads",
          title: "Advertising strategy",
          minutes: 60,
          objectives: ["Calculate the highest acquisition cost you can afford", "Design a test that changes one variable"],
          body: `Advertising multiplies what already works. If the offer does not sell in conversation, paying for traffic loses money faster.

### Start from the maths
**Maximum cost per customer = gross profit per customer − the profit you want to keep.**

*Example (illustrative):* price 600 MAD, costs 250 MAD, gross profit 350 MAD. To keep 150 MAD you can pay up to 200 MAD per customer. If 4% of clicks buy, the most you can pay per click is 200 × 0.04 = **8 MAD**.

### Three layers
- **Audience**: who sees it.
- **Message**: why they should care.
- **Offer**: what they get and at what risk.

The offer matters most, then the message, then the settings.

### Test properly
Change one variable. Decide the budget and the success measure before you start. Do not judge from a handful of clicks: three sales against two prove nothing.

### Rules
Follow the platform's policies, avoid promised results, and read the restrictions on finance, health and employment ads.`,
          exercise: "Calculate the maximum cost per customer and per click for one offer. Then write three ads that differ only in message, with a budget and a stopping rule fixed in advance.",
        },
        {
          id: "sales-brand",
          title: "Personal branding",
          minutes: 40,
          objectives: ["Write a one-sentence positioning statement", "Plan four weeks of content around three themes"],
          body: `Your brand is what people say about you when a need comes up. The aim is to be remembered for one thing by the right people.

### Position
*I help [who] achieve [result] through [method].*
"I help clinics in Casablanca cut missed appointments with WhatsApp automation" is memorable. "Digital entrepreneur" is not.

### Three content themes
1. **Teach**: solve a small problem completely.
2. **Show**: work in progress, results, mistakes.
3. **Think**: a clear opinion with reasons.

### Consistency beats intensity
Choose one platform where your buyers are and one rhythm you can keep for a year. Twice a week for a year beats daily for three weeks.

### Turn attention into business
Profile that states the offer, one link, conversations with the people who comment. Followers are a means; conversations and clients are the measure.

Share real results with permission, and do not imply income you did not earn.`,
          exercise: "Write your positioning sentence and test it on five people: can they repeat it a day later? Then plan eight posts across the three themes and publish the first two.",
        },
      ],
      quiz: [
        q("What does the five-second test check?", ["Loading speed", "Whether visitors grasp what it is, for whom and what to do", "Colour contrast", "Search ranking"], 1, "It tests the clarity of the first screen."),
        q("Gross profit is 300 MAD and you want to keep 100. If 5% of clicks buy, what is your maximum per click?", ["10 MAD", "15 MAD", "20 MAD", "5 MAD"], 0, "300 − 100 = 200 per customer; 200 × 5% = 10 MAD."),
        q("Which email figure is least reliable?", ["Replies", "Sales", "Opens", "Clicks"], 2, "Some mail apps load images automatically, which counts as an open."),
        q("Whom may you message in a WhatsApp campaign?", ["Any number you find", "People in a purchased list", "Friends of customers", "People who opted in"], 3, "Consent is required by the platform and expected by people."),
      ],
      resources: [
        { label: "Google Ads help", url: "https://support.google.com/google-ads/" },
        { label: "Meta advertising standards", url: "https://transparency.meta.com/policies/ad-standards/" },
      ],
    },
    {
      id: "sales-selling",
      title: "Selling and negotiating",
      level: "Advanced",
      lessons: [
        {
          id: "sales-persuasion",
          title: "Persuasive communication",
          minutes: 45,
          objectives: ["Lead a discovery conversation where the customer talks most", "Structure a point in under one minute"],
          body: `Persuasion starts with understanding. People accept conclusions more easily when they reach them themselves.

### Listen on purpose
Aim to talk less than the customer during discovery. Ask open questions, stay silent after asking, and summarise: *"So the real problem is the delays, not the price. Did I understand that correctly?"*

### Questions that open up
- What happens today, step by step?
- What does it cost you when it goes wrong?
- What have you already tried?
- If this were solved, what would change?

### Make a point in a minute
**Point, reason, example, point.** State it, justify it, show it, repeat it.

### Voice and presence
Slow down for what matters. Pause instead of filling. On video, look at the camera and light your face. In a second language, shorter sentences sound more confident than complex ones.

Record yourself once a week. It is uncomfortable, and nothing else improves you as fast.`,
          exercise: "Hold a 15-minute discovery conversation about someone's work. Record it with permission, measure your share of the talking, and list three questions you should have asked.",
        },
        {
          id: "sales-psychology",
          title: "Sales psychology and process",
          minutes: 45,
          objectives: ["Run a call through five stages", "Qualify a lead on need, authority, budget and timing"],
          body: `Selling is helping someone decide, including deciding not to buy.

### Five stages
1. **Open**: agree on the purpose and length of the call.
2. **Discover**: situation, problem, consequence, desired result.
3. **Present**: only what answers what they said.
4. **Discuss** concerns.
5. **Decide**: a clear next step with a date.

### Qualify honestly
- **Need**: is the problem real and costly?
- **Authority**: who else decides?
- **Budget**: is there money for this?
- **Timing**: why now?

A fast "no" is a good result. It gives you the week back.

### What buyers fear
Wasting money, looking foolish, extra work. Address these openly: what happens in the first week, what you need from them, what happens if it fails.

### Rejection
Track activity you control, such as conversations held, and not only sales. With a 20% success rate, four refusals are part of each sale.`,
          exercise: "Write a one-page call script for your main offer covering the five stages. Use it in three role-plays or real calls and revise it after each one.",
        },
        {
          id: "sales-objections",
          title: "Handling objections",
          minutes: 40,
          objectives: ["Tell an objection from a refusal", "Prepare answers to your five most common objections"],
          body: `An objection is a question in disguise. A refusal is a decision. Work on the first and respect the second.

### Four steps
1. **Listen** to the end.
2. **Acknowledge**: "That's a fair concern."
3. **Clarify**: "Too expensive compared with what?"
4. **Answer**, then check: "Does that settle it?"

### What they often mean
| They say | It may mean |
|---|---|
| It's too expensive | I do not see the value yet, or the cash is not there now |
| I need to think | A doubt I have not told you |
| Send me an email | I want to end this politely |
| We already have someone | Why should I take the risk of changing? |

### Tools
Compare the price with the cost of the problem. Offer a smaller first step. Reduce the risk with a pilot. Bring a similar case.

### The line
If the honest answer is that it does not fit, say so. That person will send you others. Pressure wins a signature and loses the client.`,
          exercise: "List the five objections you hear or expect most. Write what each may really mean, a clarifying question and an honest answer. Practise until you can say them naturally.",
        },
        {
          id: "sales-negotiation",
          title: "Negotiation",
          minutes: 60,
          objectives: ["Prepare a negotiation with target, limit and alternative", "Trade concessions instead of giving them away"],
          body: `Most negotiations are decided by preparation.

### Before
- **Alternative (BATNA)**: what you do if there is no deal. The better it is, the calmer you are.
- **Limit**: the point where the alternative is better.
- **Target**: ambitious and defensible.
- **Their side**: their interests, limits and alternatives.

### Interests, not positions
"I want 10% off" is a position. The interest may be this month's cash, so paying in two parts solves it without a discount.

### During
- Justify your number with a reason or a reference.
- After stating the price, stop talking.
- Never give without getting: *"If you pay in advance, I can deliver a week earlier."*
- Make concessions smaller each time.
- Discuss several items together: price, scope, timing, payment, duration.

### After
Summarise the agreement in writing the same day.

In many Moroccan settings relationship and patience count as much as the figures. Take the tea and the time; the deal is also about whether you can work together.`,
          exercise: "Prepare a real negotiation, such as rent, a supplier or a client, on one page: alternative, limit, target, their interests and four trades. Afterwards, note what happened and what you gave away.",
        },
        {
          id: "sales-highticket",
          title: "High-ticket sales",
          minutes: 60,
          objectives: ["Build an offer around an outcome worth many times its price", "Write a proposal with three options"],
          body: `A higher price needs a bigger problem, stronger proof and less risk. It does not need more pressure.

### Build the offer
- **Outcome** the client values in money or time.
- **Specialisation**: the expert for clinics earns more than the generalist.
- **Fewer unknowns**: a clear process, dates, named deliverables.
- **Risk shared**: a paid diagnosis first, milestones, a defined guarantee you can really honour.

### Three options
Offer a basic, a recommended and a complete version. The question changes from "yes or no" to "which one". Make each genuinely useful.

### The process
Application or qualifying call, diagnosis, proposal **presented live**, decision date. Do not just email a proposal and wait; the discussion is where doubts appear.

### Commission sales
When you sell for others, get the terms in writing: rate, when it is earned, what happens on refund. Only sell what you would recommend to family. Avoid schemes that pay mainly for recruiting people, which is the mark of a pyramid.`,
          exercise: "Design one offer worth at least five times your current average price. Write the outcome in figures, the process, the shared risk and three options. Present it to one suitable person.",
        },
      ],
      quiz: [
        q("What is a BATNA?", ["Your opening price", "Your best alternative if there is no deal", "A discount method", "The other side's limit"], 1, "It sets the point at which you should walk away."),
        q("A client says it is too expensive. What is the best first response?", ["Offer 20% off", "End the call", "Repeat the features", "Ask what they are comparing it with"], 3, "Clarify before answering; the concern may be value, cash or a competitor."),
        q("Which concession is well made?", ["A discount to be liked", "A discount after silence", "A faster delivery in exchange for payment in advance", "A free extra without mentioning it"], 2, "Trade, so that both sides gain and your price keeps its meaning."),
        q("What marks a pyramid scheme?", ["Income mainly from recruiting people", "High prices", "Written contracts", "Commission on sales"], 0, "When recruitment pays instead of real sales, it collapses and harms the last to join."),
      ],
      resources: [
        { label: "Harvard Program on Negotiation: free articles", url: "https://www.pon.harvard.edu/" },
        { label: "Getting to Yes, by Fisher and Ury (book)", url: "https://www.pon.harvard.edu/shop/getting-to-yes-negotiating-agreement-without-giving-in/" },
      ],
    },
  ],
  projects: [
    { title: "Sales page for a real offer", objective: "Publish a seven-section page and reach a clear pass in the five-second test." },
    { title: "Advertising campaign", objective: "Write three ads that differ only in message and calculate the maximum affordable cost per click." },
    { title: "Email sequence", objective: "Publish a five-email welcome sequence and measure clicks and replies from the first 100 subscribers." },
    { title: "Sales script", objective: "Write a five-stage call script and improve it over ten real or practice calls." },
    { title: "Business proposal", objective: "Present a one-page proposal with three options to a real prospect." },
    { title: "Negotiation practice", objective: "Prepare, carry out and review five negotiation scenarios." },
  ],
  monetization: ["Copywriting services", "Sales consulting", "Commission-based sales", "Marketing agency", "Personal brand"],
};
