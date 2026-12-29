import { q, type Pillar } from "../types";

export const bvc: Pillar = {
  id: "bvc",
  name: "Bourse de Casablanca",
  short: "Casablanca",
  objective: "Understand the Moroccan market and build disciplined, long-term investment knowledge.",
  defaultShare: 10,
  warning: "This is education, not financial advice. Shares can lose value, and you can lose part or all of what you invest.",
  modules: [
    {
      id: "bvc-market",
      title: "How the market works",
      level: "Beginner",
      lessons: [
        {
          id: "bvc-intro",
          title: "Introduction to the Casablanca Stock Exchange",
          minutes: 40,
          objectives: ["Name the role of five institutions in the Moroccan market", "Explain how a company and an investor use the exchange"],
          body: `The Casablanca Stock Exchange (Bourse de Casablanca), founded in 1929, is where shares and bonds of listed companies are traded. A company raises capital; investors get a share of ownership and a place to resell it.

### Who does what
- **Bourse de Casablanca** runs the market and publishes prices and indices.
- **AMMC** (Autorité Marocaine du Marché des Capitaux) regulates it, approves prospectuses and protects investors.
- **Maroclear** is the central securities depository.
- **Brokerage firms** (sociétés de bourse) send your orders to the market.
- **Bank Al-Maghrib** is the central bank and sets the key interest rate, which influences share valuations.

### Primary and secondary market
In an IPO the company sells shares to investors. Afterwards investors trade with one another, and the company receives nothing from those trades.

### What is particular here
Fewer companies than large markets, strong weight of banks, telecoms, construction and mining, and lower trading volume in many shares. Low volume means that an order can move the price and that selling quickly can be costly.

A futures market opened in 2026, starting with a contract on the MASI 20. Futures use leverage and are outside this beginner curriculum.`,
          exercise: "Visit the websites of the exchange and the AMMC. Find the current list of listed companies, one recent prospectus and the AMMC's investor education section. Save the three links.",
        },
        {
          id: "bvc-indices",
          title: "MASI and MASI 20",
          minutes: 35,
          objectives: ["Explain weighting by free-float capitalisation", "Compare a portfolio with a fair benchmark"],
          body: `An index summarises many prices in one figure.

- **MASI** (Moroccan All Shares Index) covers the listed shares.
- **MASI 20** follows twenty of the most liquid ones.
- There are also sector indices and an ESG index.

### Weighting
Companies are weighted by **free-float capitalisation**: share price × shares really available to trade. A large bank moves the index far more than a small company. When "the MASI rises", a few heavy shares may have done it.

### Price or total return
A price index ignores dividends. If you include dividends in your own performance but compare with a price index, you flatter yourself. Look for the dividend-inclusive version, or leave dividends out on both sides.

### Use it as a mirror
Choose the benchmark **before** investing, compare over the same dates, and judge over years. If you cannot beat the index after fees over a long period, a diversified fund would have been simpler.`,
          exercise: "From the exchange's website, note the five largest weights in the MASI and add them up. Write what it means for someone who thinks that buying the index is fully diversified.",
        },
        {
          id: "bvc-terms",
          title: "Stock market terminology and orders",
          minutes: 45,
          objectives: ["Define ten terms in your own words", "Choose the right order type for a thinly traded share"],
          body: `### Essential words
- **Share**: a unit of ownership.
- **Bid / ask**: the best price buyers offer / sellers accept.
- **Spread**: the gap between them, a hidden cost.
- **Liquidity**: how easily you can trade without moving the price.
- **Volume**: how much was traded.
- **Volatility**: how widely the price moves.
- **Capital gain**: profit when selling. **Dividend**: profit distributed.
- **Settlement**: when shares and money really change hands, some days after the trade.

### Orders
- **Limit order**: a maximum price when buying, a minimum when selling. It may not be filled.
- **Market order**: executes at the prices available. It may surprise you.

For a share with little volume, use a **limit order**. A market order can climb through several expensive offers.

### Trading modes
Depending on liquidity, shares trade continuously or by fixing, where orders are matched at set moments. Hours, settlement times and daily price limits are revised from time to time, so read the current rules on the exchange's website instead of relying on an old article.`,
          exercise: "Write your own definitions of ten terms without looking. Then find the current trading hours, settlement delay and daily variation limits on the official site, with the date you checked.",
        },
        {
          id: "bvc-broker",
          title: "Brokerage accounts",
          minutes: 40,
          objectives: ["Compare three intermediaries on total cost", "Verify that an intermediary is authorised"],
          body: `You cannot buy directly on the exchange. You need a securities account with an authorised intermediary, often your bank or a brokerage firm.

### Verify first
Check the intermediary in the AMMC's official list. If someone offers guaranteed returns, contacts you on social networks or asks for a transfer to a personal account, walk away and report it.

### Compare total cost
- Brokerage commission and any **minimum per order**
- Exchange and settlement commissions, plus VAT
- Custody fees
- Fees on dividends, transfers and closing

### Minimum fees hurt small orders
*Example (illustrative):* a 50 MAD minimum on a 1,000 MAD order is 5% before you start, and again when you sell. The same fee on 10,000 MAD is 0.5%.

### Also ask
Is there online access? Which order types? Who answers when something fails? What does the tax statement look like?

An alternative is an equity fund (OPCVM actions): a manager diversifies for you in exchange for annual fees.`,
          exercise: "Ask three authorised intermediaries for their full fee schedule. Calculate the cost of buying and selling 2,000 MAD and 20,000 MAD at each, and put the results in a table.",
        },
      ],
      quiz: [
        q("Which authority regulates Morocco's capital market?", ["Maroclear", "AMMC", "The MASI", "The Office des Changes"], 1, "The AMMC supervises the market and protects investors."),
        q("Why can a few companies move the MASI?", ["They trade first", "They pay for it", "The index is an average of prices", "They have a large free-float capitalisation"], 3, "Weights follow the value of the shares available to trade."),
        q("Which order suits a share with little volume?", ["A limit order", "A market order", "Any, there is no difference", "Several market orders"], 0, "It protects you from paying far above the last price."),
        q("A 40 MAD minimum fee on a 800 MAD order equals…", ["0.5%", "2%", "5%", "8%"], 2, "40 ÷ 800 = 5%."),
      ],
      resources: [
        { label: "Bourse de Casablanca", url: "https://www.casablanca-bourse.com/" },
        { label: "AMMC", url: "https://www.ammc.ma/" },
        { label: "Bank Al-Maghrib", url: "https://www.bkam.ma/" },
      ],
    },
    {
      id: "bvc-analysis",
      title: "Analysing a company",
      level: "Intermediate",
      lessons: [
        {
          id: "bvc-statements",
          title: "Reading financial statements",
          minutes: 75,
          objectives: ["Find six key figures in an annual report", "Explain how profit can rise while cash falls"],
          body: `Three statements describe one company from three angles.

### Income statement
Revenue − costs = profit, over a period. Watch whether **operating** profit grows, because one-off sales of assets can inflate net profit.

### Balance sheet
What it owns = what it owes + equity, on one date. Check the debt against equity and against yearly operating profit.

### Cash flow statement
Money that actually moved. Profit can rise while cash falls when customers pay late or stock builds up. Repeated profit without cash is a warning.

### Read in this order
1. Auditor's opinion: any reservation?
2. Cash from operations
3. Revenue and operating profit over five years
4. Debt
5. Notes: accounting changes, disputes, dealings with related parties
6. Management's comments, last, once you have your own view

### Consolidated or not
Groups publish company-only and consolidated accounts. For a group, compare **consolidated** figures, attributable to the group, with the same line in other years. Banks and insurers have different statements and need their own ratios.`,
          exercise: "Download the latest annual report of one listed company. Record revenue, net income (group share), equity, debt and shares for three years in its company profile here, with the page or link as the source.",
        },
        {
          id: "bvc-ratios",
          title: "EPS, P/E and market capitalisation",
          minutes: 60,
          objectives: ["Calculate market cap, EPS, P/E, P/B and ROE", "Say when a low P/E is a warning"],
          body: `### The formulas
- **Market capitalisation** = share price × number of shares
- **EPS** = net income ÷ number of shares
- **P/E** = share price ÷ EPS
- **P/B** = market cap ÷ equity
- **ROE** = net income ÷ equity

*Example (invented company):* price 200, 10 million shares, net income 100 million, equity 800 million.
Market cap = 2 billion. EPS = 10. P/E = 20. P/B = 2.5. ROE = 12.5%.

### Reading a P/E
A P/E of 20 means that you pay 20 years of current profit. It can be high because growth is expected or because the price is excessive. It can be low because the share is overlooked or because profit is about to fall. **The ratio asks a question; it does not answer it.**

### Compare fairly
Same sector, same year, same definition. Use several years of profit for cyclical businesses such as mining or cement, because a P/E looks lowest exactly when profits peak.

A share price of 50 is not "cheaper" than one of 5,000. Only the value of the whole company compared with its profit says anything.`,
          exercise: "Calculate the five figures for two companies of the same sector from their reports. Check them against the company profiles here, then explain the difference in P/E with evidence.",
        },
        {
          id: "bvc-dividends",
          title: "Dividends",
          minutes: 40,
          objectives: ["Calculate yield and payout ratio", "Recognise an unsustainable dividend"],
          body: `A dividend is the part of profit distributed to shareholders after approval by the general meeting.

### Two ratios
- **Yield** = dividend per share ÷ share price
- **Payout** = dividend per share ÷ EPS

*Example (invented):* dividend 6, price 150, EPS 10. Yield 4%, payout 60%.

### Dates
To receive it you must own the share before the **ex-dividend date**. On that date the price usually falls by about the dividend, so buying the day before is not free money.

### The yield trap
A yield of 12% may exist because the price collapsed. Check:
- Is the payout above 100%?
- Is it covered by cash from operations?
- Was it an exceptional distribution?
- Is debt rising to pay it?

### Net of tax
Tax is withheld at source. Work with the **net** amount when you compare with a savings account. The rate has been going down in steps since 2023, so check the current one (see the lesson on rules and taxation).`,
          exercise: "Record five years of dividends for one company in its profile, with sources. Calculate payout each year and write whether you consider the dividend sustainable and why.",
        },
        {
          id: "bvc-fundamental",
          title: "Fundamental analysis step by step",
          minutes: 75,
          objectives: ["Write a one-page investment case with a counter-argument", "Estimate value as a range"],
          body: `Fundamental analysis asks what a business is worth and compares that with the price.

### Six questions
1. **How does it earn money?** If you cannot explain it, stop.
2. **What protects it?** Brand, cost, licence, network, location.
3. **Are the figures healthy?** Growth, margins, cash, debt.
4. **Who runs and controls it?** Main shareholder, record, treatment of minorities.
5. **What could go wrong?** Regulation, commodity prices, a dominant customer.
6. **What does the price already assume?**

### Value as a range
Use a cautious, a central and an optimistic case. For instance, normal EPS × a reasonable P/E in each case. A single precise figure gives false confidence. Buying below the cautious case leaves a **margin of safety**.

### One page, with an opposing view
Write the case, then write the best argument **against** it. Finish with: *"I would change my mind if…"*. Date it and do not edit it later. Your old pages will teach you more than any course.`,
          exercise: "Write a one-page case on a listed company answering the six questions with sources. Add the opposing argument and the sentence \"I would change my mind if…\", and save it as the thesis in the profile.",
        },
        {
          id: "bvc-technical",
          title: "Technical analysis and its limits",
          minutes: 50,
          objectives: ["Read a price chart with volume and moving averages", "State three limits of technical analysis"],
          body: `Technical analysis studies price and volume. It says nothing about the value of the business.

### Basics
- **Trend**: higher highs and higher lows, or the opposite.
- **Support and resistance**: zones where buying or selling appeared before.
- **Moving average**: smooths the noise and reacts late by design.
- **Volume**: a movement with little volume deserves less trust.

### Limits
1. Patterns are easy to see afterwards and hard to define beforehand.
2. Evidence that simple rules beat the market after costs is weak.
3. In thinly traded shares, one order can draw the "pattern".

### A sensible use
Long-term investors can use charts for context: how far has it moved, how volatile is it, where is my entry compared with the past years? Let analysis of the business decide **what**, and use the chart at most for **when**.

If you use a signal, write the rule precisely and test it on history, including fees. The strategy tester in the Investment Center does this with prices you import.`,
          exercise: "Import at least one year of prices for a share from an official source. Test the moving-average rule against simply holding, with realistic fees, and write what you conclude and what you cannot conclude.",
        },
      ],
      quiz: [
        q("Price 300, EPS 15. What is the P/E?", ["4,500", "15", "20", "5"], 2, "300 ÷ 15 = 20."),
        q("Why can a very low P/E be a warning?", ["Profit may be about to fall", "It is always a bargain", "The company has no debt", "The index is high"], 0, "The price may already reflect lower profits to come."),
        q("Dividend 12, EPS 10. What does it tell you?", ["The yield is 12%", "The payout is above 100%, so it may not last", "The share is cheap", "The company is growing"], 1, "It pays out more than it earned."),
        q("A cement maker looks cheapest on P/E when…", ["its price is highest", "it lists new shares", "interest rates fall", "its profits are at a cyclical peak"], 3, "High temporary profit pushes the ratio down just before it falls."),
      ],
      resources: [
        { label: "AMMC: publications and investor education", url: "https://www.ammc.ma/fr/espace-epargnants" },
        { label: "Bourse de Casablanca: issuers and notices", url: "https://www.casablanca-bourse.com/" },
      ],
    },
    {
      id: "bvc-portfolio",
      title: "Portfolio, risk and rules",
      level: "Advanced",
      lessons: [
        {
          id: "bvc-diversification",
          title: "Portfolio diversification",
          minutes: 45,
          objectives: ["Measure concentration by company and sector", "Explain which risk diversification cannot remove"],
          body: `Diversification reduces the damage from being wrong about one company. It cannot remove the risk of the whole market falling.

### Three levels
1. **Companies**: one failure should not decide your future.
2. **Sectors**: five banks are one bet on banking.
3. **Asset types**: shares, bonds, cash, property, your own business.

Your job, your business and your home are already in Morocco. A portfolio only of Moroccan shares adds to the same risk. Investing abroad as a resident is subject to foreign-exchange rules, so check with the Office des Changes or your bank first.

### Set limits in advance
For example: no company above 10–15%, no sector above 30%. These are starting points, not laws.

### Rebalance
Once or twice a year, bring weights back to target. This forces you to sell a little of what became expensive. Use new savings for it first, because it saves fees and tax.

### Too much
Forty tiny positions with minimum fees cost more than they protect, and nobody can follow forty companies.`,
          exercise: "Create a virtual portfolio of six to ten shares with written limits per company and sector. Check the allocation view and correct any limit you broke.",
        },
        {
          id: "bvc-risk",
          title: "Risk management",
          minutes: 45,
          objectives: ["Calculate the gain needed to recover from a loss", "Write an investment policy of one page"],
          body: `The first aim is to stay in the game.

### Losses are not symmetrical
| Loss | Gain needed to recover |
|---|---|
| 10% | 11% |
| 25% | 33% |
| 50% | 100% |
| 80% | 400% |

Formula: loss ÷ (1 − loss).

### Before the first dirham
1. Repay expensive debt.
2. Keep an emergency reserve, often three to six months of expenses, in cash.
3. Invest only money that you will not need for at least five years.
4. Never borrow to invest in shares.

### Kinds of risk
Market, company, liquidity (you cannot sell at a fair price), concentration, currency, and **behaviour**: selling in panic, buying in excitement.

### One-page policy
Goal, horizon, monthly amount, allowed assets, limits, when you review, reasons that permit a sale. "The price fell" is not a reason by itself; "the reason I bought no longer holds" is.

Write it while you are calm. It is for the day that you are not.`,
          exercise: "Write your one-page investment policy. Then imagine that the market falls 35% in a month and write exactly what the policy tells you to do.",
        },
        {
          id: "bvc-longterm",
          title: "Long-term investing",
          minutes: 45,
          objectives: ["Calculate compound growth with regular contributions", "Compare returns after inflation and fees"],
          body: `Time does most of the work, provided that you leave it alone.

### Compounding
1,000 MAD a month for 10 years is 120,000 MAD paid in. At a **hypothetical** 6% a year it would become about 164,000 MAD; at 3%, about 140,000 MAD. Nobody can promise either figure, and some decades lose money.

### Real return
Return − inflation is what your purchasing power gains. 5% with 3% inflation is about 2%.

### Fees compound too
Over 30 years, an extra 1.5% a year can take around a third of the final amount.

### Regular investing
Investing the same amount each month removes the question of timing and buys more when prices are low. It does not guarantee a profit.

### Review, do not watch
Read company results twice a year. Checking prices daily produces the urge to act, and acting often costs money.

For most people in your phase, **raising income and saving more** has a larger effect than a better choice of shares. A 2% better return on 20,000 MAD is 400 MAD; one automation client may be worth ten times that.`,
          exercise: "In Performance, open the financial independence projection. Run it with 2%, 4% and 6% real return, and write which matters more over ten years: your return or your monthly saving.",
        },
        {
          id: "bvc-rules",
          title: "Moroccan regulations and taxation",
          minutes: 50,
          objectives: ["Find the current tax rules in an official source", "Keep the records needed for a tax return"],
          body: `*Researched in December 2026 from secondary sources. Tax law changes every year with the finance law. Confirm each point with the DGI, your intermediary or an accountant.*

### Capital gains on shares
For individuals, published guides give **15%** on gains from shares listed in Casablanca and 20% on unlisted shares. They also describe an exemption when total **sales** in the year do not exceed 30,000 MAD. That threshold looks at the amount sold, not at the gain.

### Dividends
Tax is withheld at source. The rate has been falling in steps from 15% towards 10%. **Sources disagree on 2026**: some state 10%, others 11.25% on profits of the 2026 financial year. The date of the profit matters, so ask before relying on a figure.

### Losses and declarations
Ask your intermediary what it withholds and declares for you, how losses are offset and for how long, and which statement you receive each year.

### Your protection
The AMMC authorises intermediaries, approves public offers and publishes warnings. Insider trading, meaning using important information before it is public, is illegal, even as a tip from a friend.

### Records to keep
Every trade confirmation, fee, dividend and annual statement. This app can hold copies of figures, but the official documents remain your proof.`,
          exercise: "Open the DGI website and find the current General Tax Code. Write down the articles and rates for listed shares and dividends, with the date, and correct this lesson in your notes if anything has changed.",
        },
      ],
      quiz: [
        q("You lose 50%. What gain brings you back to the start?", ["50%", "75%", "100%", "150%"], 2, "Half of the capital has to double."),
        q("Which risk remains in a well-diversified share portfolio?", ["That the whole market falls", "That one company fails", "That one sector declines", "None"], 0, "Market risk cannot be diversified away with shares alone."),
        q("According to published guides, the 30,000 MAD exemption is measured on…", ["the gain", "total sales in the year", "dividends", "the account balance"], 1, "It concerns the amount sold during the year, not the profit."),
        q("Which is a valid reason to sell under a good policy?", ["The price fell today", "A friend is worried", "You are bored", "The reason you bought no longer holds"], 3, "Decisions follow the thesis, not the mood."),
      ],
      resources: [
        { label: "Direction Générale des Impôts", url: "https://www.tax.gov.ma/" },
        { label: "AMMC", url: "https://www.ammc.ma/" },
        { label: "Office des Changes", url: "https://www.oc.gov.ma/" },
      ],
    },
  ],
  projects: [
    { title: "Moroccan stock watchlist", objective: "Follow ten companies from at least five sectors, each with a written reason." },
    { title: "Company analysis", objective: "Complete a one-page case with an opposing argument for three listed companies." },
    { title: "Sector comparison", objective: "Compare three companies of one sector on five ratios over three years." },
    { title: "Dividend monitor", objective: "Record five years of dividends for five companies, with sources and payout ratios." },
    { title: "Virtual portfolio", objective: "Run a simulated portfolio for six months under a written policy." },
    { title: "Investment report", objective: "Publish a half-yearly report on the virtual portfolio, including mistakes." },
  ],
  monetization: ["Long-term capital growth", "Dividend income", "Financial literacy applied to your own business"],
};
