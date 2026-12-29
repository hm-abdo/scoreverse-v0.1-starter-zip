import { q, type Pillar } from "../types";

export const business: Pillar = {
  id: "business",
  name: "Digital Business Models",
  short: "Business",
  objective: "Build scalable digital businesses with recurring revenue.",
  defaultShare: 20,
  modules: [
    {
      id: "biz-funnels",
      title: "Online sales funnels",
      level: "Beginner",
      lessons: [
        {
          id: "biz-leads",
          title: "Lead generation and lead magnets",
          minutes: 50,
          objectives: ["Create a lead magnet that solves one problem in under ten minutes", "Calculate cost per lead and cost per customer"],
          body: `A funnel is the path from stranger to customer. It starts by exchanging something useful for permission to continue.

### A good lead magnet
- Solves **one** problem quickly.
- Is used by the same people who would buy the paid offer.
- Leads naturally to that offer.

A checklist, calculator, template or short audit usually beats a 60-page e-book, because people actually use it.

### Where leads come from
Direct outreach, content, partnerships, search, ads and referrals. At the start, outreach and referrals are the fastest because they need no audience.

### Count what matters
*Example (illustrative):* 1,000 MAD of ads brings 50 leads, so 20 MAD per lead. If 2 of them buy, each customer cost 500 MAD. Another source at 40 MAD per lead, where 5 of 25 buy, costs 200 MAD per customer. **The more expensive leads were cheaper customers.**`,
          exercise: "Create a lead magnet in one day. Offer it personally to 20 suitable people, and record how many accept, use it and ask about the paid offer.",
        },
        {
          id: "biz-conversion",
          title: "Landing pages and conversion optimisation",
          minutes: 60,
          objectives: ["Find the weakest step of a funnel from its numbers", "Write a testable hypothesis"],
          body: `Optimisation is finding the biggest leak and fixing it, not changing button colours.

### Map the steps
| Step | People | Rate |
|---|---|---|
| Visit | 2,000 | |
| Lead | 100 | 5% |
| Call | 40 | 40% |
| Sale | 4 | 10% |

*(Illustrative figures.)* Compare each rate with your own history. Then watch real people use the weak step.

### Ask why
Five short interviews and a few session recordings explain what the numbers cannot. Common causes are an unclear offer, a promise that does not match the ad, a slow page, a long form or missing proof.

### Write a hypothesis
*Because we saw [evidence], we believe [change] will improve [measure].*

### Small numbers mislead
With 100 visits, going from 5 to 8 sales can easily be chance. At low volume, make bold changes and talk to customers. Formal A/B tests come later, when you have hundreds of conversions per version.`,
          exercise: "Build a funnel in the Business Lab with real or planned figures. Identify the weakest step, collect three pieces of evidence, and write one hypothesis with a measure.",
        },
        {
          id: "biz-nurture",
          title: "Email nurturing in a funnel",
          minutes: 40,
          objectives: ["Map content to three stages of readiness", "Segment a list by behaviour"],
          body: `Most leads are not ready today. Nurturing keeps you useful until they are.

### Three stages
1. **Understands the problem**: teach and diagnose.
2. **Compares solutions**: cases, comparisons, how you work.
3. **Ready to decide**: offer, guarantee, answers to doubts.

### Segment by what people do
Clicked on pricing, attended the call, bought once: behaviour tells you more than age or city. Start with three segments: new, interested, customer.

### Rhythm
A welcome sequence, then a regular useful email, with an offer from time to time. If every email sells, people stop reading; if none does, nobody buys.

### Clean up
Every few months, ask silent subscribers whether they want to stay and remove those who do not answer. A smaller active list delivers better and costs less.`,
          exercise: "Map ten email ideas to the three stages. Define the behaviour that moves a person from one segment to the next, and build that rule in your email tool or n8n.",
        },
        {
          id: "biz-retention",
          title: "Upselling, cross-selling and retention",
          minutes: 50,
          objectives: ["Calculate customer lifetime value", "Design one upsell that improves the customer's result"],
          body: `Selling again to a satisfied customer is usually easier than finding a new one.

### Definitions
- **Upsell**: a better version of what they are buying.
- **Cross-sell**: something that goes with it.
- **Retention**: they stay or come back.

Offer them at the moment they help. A maintenance plan makes sense when the automation goes live, not in the first message.

### Lifetime value
**Average order × orders per year × years × gross margin.**
*Example (illustrative):* 400 MAD × 3 × 2 years × 40% = **960 MAD**. That is the ceiling for what a customer is worth before acquisition cost.

### Why customers leave
They never got the first result, nobody noticed that they stopped using it, or the problem ended. So:
1. Reach a first success within days.
2. Watch for falling usage and call.
3. Ask people who leave why, and write it down.

Retention is a product and service quality measure long before it is a marketing measure.`,
          exercise: "Calculate lifetime value for one offer using your own assumptions. Write one upsell and one cross-sell with the exact moment you would propose each and how it helps the customer.",
        },
      ],
      quiz: [
        q("Source A costs 20 MAD per lead and 4% buy. Source B costs 40 MAD and 20% buy. Which is cheaper per customer?", ["A", "B", "They are equal", "Impossible to say"], 1, "A: 20 / 0.04 = 500 MAD. B: 40 / 0.20 = 200 MAD."),
        q("What makes a good lead magnet?", ["It is as long as possible", "It attracts everybody", "It quickly solves one problem of future buyers", "It contains your biography"], 2, "It should attract the buyers and lead to the offer."),
        q("You have 100 visits. Version B got 8 sales against 5. What can you conclude?", ["B is 60% better", "A is better", "Ads do not work", "Very little; it may be chance"], 3, "The sample is too small."),
        q("Order 500 MAD, 2 orders a year, 3 years, 30% margin. Lifetime value?", ["900 MAD", "3,000 MAD", "450 MAD", "1,500 MAD"], 0, "500 × 2 × 3 × 0.3 = 900 MAD."),
      ],
      resources: [
        { label: "Baymard Institute: checkout and usability research", url: "https://baymard.com/blog" },
        { label: "Google Analytics help", url: "https://support.google.com/analytics/" },
      ],
    },
    {
      id: "biz-ecommerce",
      title: "E-commerce",
      level: "Intermediate",
      lessons: [
        {
          id: "biz-niche",
          title: "Niche and market research",
          minutes: 60,
          objectives: ["Score three niches on five criteria", "Estimate demand from two independent sources"],
          body: `A niche is a group of people with a shared problem, not a product category.

### Score each from 1 to 5
1. **Pain or passion**: how much do they care?
2. **Purchasing power** and habit of buying online.
3. **Reach**: can you find them without a large budget?
4. **Competition**: some is good; it proves demand.
5. **Your advantage**: knowledge, access, language.

### Estimate demand
Use search trends, marketplace reviews, ad libraries, group activity and conversations. One source can mislead; two that agree are evidence. Write down what is a **fact** and what is an **estimate**.

### Read competitors' bad reviews
Three-star reviews are the best free research there is: customers who wanted the product and explain what was missing.

### Bottom-up sizing
People you can reach × share who buy × average order. "1% of a huge market" is a wish, not a calculation.`,
          exercise: "Score three niches in the Business Lab. For the winner, collect two demand signals and summarise 30 competitor reviews into the three most common complaints.",
        },
        {
          id: "biz-validation",
          title: "Product validation",
          minutes: 50,
          objectives: ["Design a test that asks for a commitment", "Fix a pass mark before running it"],
          body: `Validation means finding out cheaply whether strangers will pay.

### Signals, from weak to strong
1. "Great idea!" (politeness)
2. Email address
3. Time: a call, a detailed answer
4. **Deposit or pre-order**
5. A second purchase

### Tests
- **Pre-order page** with an honest delivery date.
- **Small batch**: 20 units before 500.
- **Manual version**: do the service by hand before automating.
- **Marketplace listing** to observe demand.

### Decide beforehand
*"If at least 10 of 200 visitors pre-order within two weeks, I order a batch. Otherwise I change the offer or stop."* Without a rule set in advance, hope will read any result as a yes.

### Unit economics
Price − product − packaging − delivery − payment fees − returns − advertising = what remains. Do this **before** ordering stock. If the remainder is thin on paper, it will be negative in practice.`,
          exercise: "Design a two-week validation test with a pass mark and a maximum budget. Calculate the unit economics, including a realistic return rate, and run the test.",
        },
        {
          id: "biz-platforms",
          title: "Shopify and WooCommerce",
          minutes: 60,
          objectives: ["Choose a platform with a three-year cost comparison", "List the pages and settings needed before launch"],
          body: `| | Shopify | WooCommerce |
|---|---|---|
| Type | Hosted subscription | Free WordPress plugin; you host |
| Start | Fast | More setup |
| Upkeep | Handled for you | Updates, backups and security are yours |
| Flexibility | High, within its rules | Very high |
| Costs | Plan, apps, fees | Hosting, extensions, maintenance |

Compare **three years** of total cost, including apps and your time. Then check payments: which providers accept a business registered in Morocco, in which currencies, and how they pay out. Payment availability often decides the platform.

### Before launch
- Product pages with your own photos, dimensions and delivery times
- Delivery, returns, privacy and terms pages
- Company identity and contact details
- Test orders: card, cash on delivery, refund, failed payment
- Order emails or messages in the right language
- Speed on a mid-range phone

Moroccan law 31-08 protects consumers, including for distance selling. Read its information and withdrawal rules before you publish your terms.`,
          exercise: "Create a trial store with three products. Place a test order from a phone, time each step, and list everything that confused you. Compare three-year costs of both platforms.",
        },
        {
          id: "biz-positioning",
          title: "Positioning and customer acquisition",
          minutes: 50,
          objectives: ["Write a positioning statement against the real alternative", "Choose one acquisition channel with a 30-day plan"],
          body: `Positioning answers one question: why this, instead of what I do now?

### Statement
*For [who], [product] is the [category] that [main difference], unlike [real alternative].*

The real alternative is often not a competitor but a spreadsheet, a cousin or doing nothing.

### Ways to differ
A narrower audience, faster delivery, better guidance, a bundle, local language and service. Lower price is the easiest to copy and the hardest to survive.

### One channel first
| Channel | Speed | Cost | Good when |
|---|---|---|---|
| Direct contact | Fast | Time | High order value |
| Ads | Fast | Money | Proven margins |
| Content | Slow | Time | Expertise matters |
| Partners | Medium | Commission | They already have the audience |
| Search | Slow | Time | People search for the solution |

Commit to one for 30 days with a daily action and a weekly figure. Spreading thinly over five channels teaches you nothing about any of them.`,
          exercise: "Write your positioning statement and show it with two competitors' statements, unlabelled, to five people. Which would they choose? Then write a 30-day plan for one channel.",
        },
        {
          id: "biz-logistics",
          title: "Logistics and customer service",
          minutes: 45,
          objectives: ["Calculate the true cost of a failed delivery", "Write a returns process a customer can follow"],
          body: `Marketing brings the first order. Delivery and service decide on the second.

### Cash on delivery
It is common in Morocco and builds trust, but some parcels are refused. Each refusal costs delivery out, delivery back, packaging, and blocked stock.

*Example (illustrative):* 100 parcels, 25 refused, 45 MAD lost on each = 1,125 MAD. Spread over 75 successful orders, that adds **15 MAD to the cost of each sale**.

Reduce it: confirm each order by phone or WhatsApp, state the total clearly, deliver quickly, offer a small advantage for paying in advance, and flag repeat refusers.

### Carriers
Test two. Compare delivery time, refusal rate, payout delay for collected cash and how they handle problems. Payout delay is a cash flow question that surprises many beginners.

### Service standards
Reply time, returns in clear steps, and one person who owns each problem. Keep a log of causes: fixing the top cause each month improves the business more than answering faster.`,
          exercise: "Calculate your real delivery cost per successful order at 10%, 20% and 30% refusals. Write the confirmation message and the returns procedure, then ask someone to follow it.",
        },
      ],
      quiz: [
        q("What is the strongest validation signal?", ["Compliments from friends", "An email address", "A paid pre-order", "Many page views"], 2, "Money is a commitment; the others cost almost nothing."),
        q("When should the pass mark of a test be set?", ["Before the test", "Halfway", "After seeing the data", "Never"], 0, "Otherwise you will adjust the mark to the result."),
        q("100 parcels are sent, 20 refused at 40 MAD each. What extra cost does each successful order carry?", ["8 MAD", "40 MAD", "4 MAD", "10 MAD"], 3, "800 MAD / 80 successful orders = 10 MAD."),
        q("Which factor often decides the platform for a Moroccan store?", ["The number of themes", "Whether payment providers support your business and payouts", "The logo editor", "The age of the platform"], 1, "Without workable payments, nothing else matters."),
      ],
      resources: [
        { label: "Shopify help centre", url: "https://help.shopify.com/" },
        { label: "WooCommerce documentation", url: "https://woocommerce.com/documentation/" },
        { label: "Google Trends", url: "https://trends.google.com/" },
      ],
    },
    {
      id: "biz-digital-products",
      title: "Digital products and affiliate marketing",
      level: "Intermediate",
      lessons: [
        {
          id: "biz-courses",
          title: "Online courses",
          minutes: 50,
          objectives: ["Define a course by the result a student can show", "Pre-sell a live version before recording"],
          body: `People do not buy videos. They buy being able to do something afterwards.

### Design backwards
1. **Result**: "Publish an online store that takes payments."
2. **Milestones**: four to six visible steps.
3. **Lessons**: only what each milestone needs.
4. **Practice**: every lesson ends with something done.

Cut everything that is merely interesting.

### Live first
Sell a small live group before recording. You are paid to learn what students misunderstand, you get real testimonials, and you avoid months spent on something nobody wanted. Record the improved version afterwards.

### Completion
Many buyers never finish. Short lessons, deadlines, feedback and a group help, and finished students bring the next ones.

### Be honest
Promise what the course teaches, not the income it brings. State who it is not for, and publish a refund policy.`,
          exercise: "Write a one-page course outline from the result backwards. Offer a live version to ten people who fit, with a price and a date, and note every question they ask.",
        },
        {
          id: "biz-templates",
          title: "Templates and e-books",
          minutes: 40,
          objectives: ["Create a template from work you already do", "Set up automatic delivery and updates"],
          body: `Templates sell finished effort. The buyer saves hours, and you make it once.

### Find one
Look at what you made more than twice: a spreadsheet, a contract checklist, an n8n workflow, a proposal. If colleagues ask for it, others may pay.

### Make it usable by a stranger
- A two-minute start guide
- Example data that can be cleared
- One page of common problems
- A version number and a change log

### E-books
Short and practical beats long. Pair it with a worksheet or a template, because the tool is often worth more than the text.

### Sell it
A page with screenshots of the inside, a price based on hours saved, automatic delivery and a clear licence: personal use, client use, no resale. Check which tax and invoicing rules apply to digital sales in your buyers' countries, since some marketplaces handle this for you.

Do not sell AI-generated text you have not checked. Your name is on it.`,
          exercise: "Turn one thing you already made into a template with a start guide. Watch one person use it without helping them, fix what stopped them, then put it on sale.",
        },
        {
          id: "biz-memberships",
          title: "Memberships and digital subscriptions",
          minutes: 45,
          objectives: ["Explain what makes members stay after month three", "Calculate the effect of churn on a member base"],
          body: `A subscription is a promise that you repeat every month.

### What people pay for monthly
- **Access**: a community or an expert
- **Fresh material**: data, templates, analysis
- **Accountability**: progress with others
- **A tool** they use every week

A library of old content alone rarely keeps people.

### The mathematics of leaving
**Churn** is the share of members who leave each month. At 10% churn, losing 10 of 100 members means that you need 10 new ones just to stand still. Average membership length is roughly 1 ÷ churn: 10 months at 10%, 20 months at 5%.

Your base stops growing when new members = members × churn. With 15 new members a month and 10% churn, growth ends near **150 members**.

### Before launching
Can you deliver for two years? Start with a fixed period, such as 12 weeks, to learn without an endless promise. Make cancelling easy: people come back to companies that let them go.`,
          exercise: "Design a membership with a weekly rhythm you could keep for two years. Calculate the maximum number of members at 5%, 10% and 15% churn with 15 new members a month.",
        },
        {
          id: "biz-affiliate",
          title: "Affiliate marketing",
          minutes: 40,
          objectives: ["Choose programmes using four criteria", "Write a disclosure that a reader will notice"],
          body: `An affiliate earns a commission for a sale that they referred. It works when trust comes first and the link second.

### Choose a programme
1. You use the product or have tested it seriously.
2. It fits your audience's problem.
3. The terms are clear: rate, tracking period, refunds, payout threshold and method in Morocco.
4. Commission is paid for sales to real customers, not for recruiting.

Recurring commission on software can be worth more than a large one-time amount.

### Content that works
Comparisons, tutorials that solve a problem with the product, and honest reviews including who should **not** buy it.

### Build a system
Link tracking, an email sequence, a quarterly check for broken links and changed terms. Do not depend on one programme, because rates can change overnight.

### Disclose
Say clearly, near the link, that you may earn a commission. It is required in many countries and by many programmes, and readers respect it.`,
          exercise: "Compare three programmes for tools you really use against the four criteria. Write one honest tutorial with a clear disclosure and publish it.",
        },
      ],
      quiz: [
        q("Why run a course live before recording it?", ["It is always cheaper to host", "Videos do not sell", "You learn what students misunderstand while being paid", "It avoids refunds"], 2, "Real students shape the recorded version."),
        q("With 20 new members a month and 10% churn, where does growth stop?", ["200 members", "2,000 members", "20 members", "It never stops"], 0, "20 ÷ 0.10 = 200."),
        q("What should an affiliate reader see near the link?", ["The commission rate", "Nothing", "A discount timer", "A clear statement that you may earn a commission"], 3, "Disclosure is required in many places and keeps trust."),
        q("What makes a template usable by strangers?", ["A long licence", "A start guide and example data", "More features", "A high price"], 1, "The buyer has none of your context."),
      ],
      resources: [
        { label: "US FTC: disclosure guide for influencers", url: "https://www.ftc.gov/business-guidance/resources/disclosures-101-social-media-influencers" },
        { label: "Teachable blog: course creation", url: "https://teachable.com/blog" },
      ],
    },
    {
      id: "biz-saas",
      title: "SaaS",
      level: "Advanced",
      lessons: [
        {
          id: "biz-saas-models",
          title: "SaaS business models and metrics",
          minutes: 50,
          objectives: ["Calculate MRR, churn, LTV and CAC payback", "Explain why churn limits growth"],
          body: `Software as a service sells ongoing use. Costs come early and revenue comes monthly, so a few figures decide survival.

### Core metrics
- **MRR**: monthly recurring revenue.
- **Churn**: share of customers or revenue lost each month.
- **ARPA**: average revenue per account.
- **LTV** ≈ ARPA × gross margin ÷ monthly churn.
- **CAC**: sales and marketing cost per new customer.
- **Payback** = CAC ÷ (ARPA × gross margin), in months.

*Example (illustrative):* ARPA 300 MAD, margin 80%, churn 5%, CAC 960 MAD.
LTV = 300 × 0.8 ÷ 0.05 = **4,800 MAD**. LTV/CAC = 5. Payback = 960 ÷ 240 = **4 months**.

### Models
Per user, by usage, by tier, or one flat price. The best unit grows as the customer gets more value.

### Micro-SaaS
A narrow tool for a narrow audience, run by one or two people. Low cost and direct contact with customers make it a realistic first step from automation services.`,
          exercise: "Model a micro-SaaS with your own assumptions: ARPA, margin, churn and CAC. Find which single change, among 20% improvements, raises LTV/CAC the most.",
        },
        {
          id: "biz-saas-mvp",
          title: "Product validation and MVP",
          minutes: 60,
          objectives: ["Interview ten users without pitching", "Define an MVP by the one job it completes"],
          body: `The risk in software is rarely whether you can build it. It is whether anyone needs it enough to change their habits.

### Interview about the past
- "Tell me about the last time this happened."
- "What did you do about it? What did it cost?"
- "Have you looked for a solution?"

Avoid "Would you use…?" People are kind about the future and accurate about the past.

### Look for workarounds
A complicated spreadsheet that someone maintains every week is proof of need.

### MVP
The smallest version that completes **one whole job** for one kind of user. It may be partly manual behind the screen. It must be reliable, not complete.

### Sequence
1. Ten interviews
2. A clickable sketch shown to five of them
3. Three who agree to pay for a pilot
4. Build in weeks, not months
5. Watch usage weekly

If people pay but do not use it, you have a sales success and a product failure, and churn will follow.`,
          exercise: "Hold five interviews about a problem using only questions about the past. List the workarounds you found, then define an MVP in one sentence and what it will deliberately leave out.",
        },
        {
          id: "biz-saas-pricing",
          title: "Subscription pricing",
          minutes: 45,
          objectives: ["Set a price from value, cost and alternatives", "Design tiers that grow with the customer"],
          body: `Three numbers frame a price: your **cost** is the floor, the customer's **value** is the ceiling, and the **alternatives** set expectations between them.

### Value first
If the tool saves 10 hours a month worth 50 MAD each, it creates 500 MAD. A price of 100 to 200 MAD leaves the customer clearly ahead.

### Tiers
- **Starter** for the smallest real customer
- **Standard** for most people
- **Pro** for heavy use or teams

Separate them by a unit that follows value, such as number of clients or messages, instead of hiding basic features.

### Practical choices
- Annual payment: offer around two months free to improve cash and reduce churn.
- Free trial or free plan? A free plan costs support for ever; begin with a trial.
- Raise prices for new customers first, and tell existing ones early.

### Testing
If nobody ever hesitates at the price, it is probably too low. Remember to include AI usage per customer in the cost, because a heavy user can cost more than they pay.`,
          exercise: "Use the pricing calculator in the Business Lab for one product. Write three tiers with their limits, and check that the heaviest allowed user in each tier is still profitable.",
        },
        {
          id: "biz-saas-growth",
          title: "Acquisition and retention for SaaS",
          minutes: 50,
          objectives: ["Define the activation moment of a product", "Read a cohort table"],
          body: `### The first ten customers
They come from personal contact: interviews, your clients, communities. Do the onboarding yourself. What you learn is worth more than their subscription.

### Activation
Find the action after which people tend to stay, such as connecting an account and seeing the first report. Shorten the path to that moment before spending on advertising.

### Cohorts show the truth
Group customers by the month they joined and see how many remain.

| Joined | Month 1 | Month 2 | Month 3 |
|---|---|---|---|
| January | 100% | 80% | 75% |
| February | 100% | 85% | 82% |

*(Illustrative.)* The February line is better, so a change worked, even if total revenue hides it.

### Reduce churn
Help people succeed in the first week, retry failed card payments, contact inactive accounts, and ask leavers for the reason.

### Then scale one channel
Search content, partnerships or integrations in the marketplaces of tools your customers already use.`,
          exercise: "Define the activation moment for a product you know or plan. List each step before it, remove or automate two, and design the message sent to someone who stops halfway.",
        },
      ],
      quiz: [
        q("ARPA 200 MAD, margin 75%, monthly churn 5%. What is the LTV?", ["1,500 MAD", "4,000 MAD", "2,000 MAD", "3,000 MAD"], 3, "200 × 0.75 ÷ 0.05 = 3,000 MAD."),
        q("Which interview question is most reliable?", ["Would you use this app?", "What did you do the last time this happened?", "Do you like the idea?", "How much would you pay one day?"], 1, "Past behaviour is evidence; opinions about the future are not."),
        q("What should an MVP do?", ["Complete one whole job for one kind of user", "Contain every planned feature in rough form", "Impress investors", "Be free for ever"], 0, "Small in scope, but complete and reliable."),
        q("What is a good unit for separating price tiers?", ["The colour theme", "Access to support for bugs", "Something that grows with customer value", "The number of logins"], 2, "Then paying more goes with getting more."),
      ],
      resources: [
        { label: "Y Combinator startup library", url: "https://www.ycombinator.com/library" },
        { label: "Stripe guides on SaaS and pricing", url: "https://stripe.com/guides" },
      ],
    },
  ],
  projects: [
    { title: "Niche online store", objective: "Launch a store with three products and complete ten orders from strangers." },
    { title: "Digital product", objective: "Publish one template or short course and make five sales." },
    { title: "Sales funnel", objective: "Build a funnel from lead magnet to offer and measure every step for 30 days." },
    { title: "Micro-SaaS", objective: "Get three paying pilot customers for a tool that does one job." },
    { title: "Affiliate marketing system", objective: "Publish five honest tutorials with tracked links and clear disclosures." },
  ],
  monetization: ["E-commerce margins", "Digital product sales", "Memberships", "SaaS subscriptions", "Affiliate commission"],
};
