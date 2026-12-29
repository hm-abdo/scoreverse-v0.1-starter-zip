import { q, type Pillar } from "../types";

export const crypto: Pillar = {
  id: "crypto",
  name: "Cryptocurrency & Trading",
  short: "Crypto",
  objective: "Understand blockchain, crypto markets and risk through study and simulation.",
  defaultShare: 5,
  warning: "Crypto trading is highly risky and most active traders lose money. Nothing here promises a profit. Practise with simulated money only, and check Moroccan law before doing anything real.",
  modules: [
    {
      id: "crypto-foundations",
      title: "Technology, security and law",
      level: "Beginner",
      lessons: [
        {
          id: "crypto-blockchain",
          title: "Blockchain fundamentals",
          minutes: 45,
          objectives: ["Explain blocks, hashes and consensus to a beginner", "Decide whether a use case needs a blockchain"],
          body: `A blockchain is a shared record that many computers keep together, without a central owner.

### How it holds together
- **Transactions** are signed with a private key.
- A **block** groups transactions and contains the **hash** (fingerprint) of the previous block. Changing an old entry changes every later fingerprint.
- **Consensus** rules decide which block comes next. *Proof of work* costs energy; *proof of stake* puts deposited coins at risk.

### What it gives and does not give
It gives a history that is very hard to rewrite. It does **not** guarantee that what was entered is true, that a project is honest or that a coin has value.

### Do you need one?
Only if several parties who do not trust each other must share a record and no acceptable neutral party exists. In most business cases an ordinary database is faster, cheaper and easier to correct.

### Public is not private
On most networks every transaction is visible for ever. An address is a pseudonym, and it can often be linked to a person.`,
          exercise: "Explain a blockchain to someone in three minutes without jargon and ask them to repeat it. Then take three business ideas and argue for each whether a database would do.",
        },
        {
          id: "crypto-bitcoin",
          title: "Bitcoin",
          minutes: 45,
          objectives: ["Explain the 21 million limit and halvings", "Give two arguments for and two against Bitcoin as a store of value"],
          body: `Bitcoin started in January 2009, following a paper signed Satoshi Nakamoto. It lets people transfer value without a bank.

### Supply
New coins reward miners. About every four years the reward **halves**: in April 2024 it fell to 3.125 BTC per block. The total can never exceed 21 million. Each bitcoin divides into 100 million **satoshis**.

### Arguments for
Predictable supply, a long operating record, no central issuer, transferable worldwide.

### Arguments against
Very high volatility: falls of more than 70% from a peak have happened several times. It produces no income, so its price depends on what the next buyer will pay. Energy use, legal limits and the loss of keys are real concerns.

### Think clearly
A limited supply does not by itself create value; demand does. "It recovered every time" describes a short history, not a law.

You can study Bitcoin in depth without owning any. The original paper has nine pages and is readable.`,
          exercise: "Read the Bitcoin white paper and summarise each section in one sentence. Then write the strongest argument against your own current opinion of Bitcoin.",
        },
        {
          id: "crypto-ethereum",
          title: "Ethereum and smart contracts",
          minutes: 45,
          objectives: ["Explain a smart contract with an example", "List four risks of decentralised finance"],
          body: `Ethereum, launched in 2015, adds programs to the blockchain. Since September 2022 it has used proof of stake.

### Smart contracts
A smart contract is code that runs exactly as written when someone calls it. *Example*: hold a buyer's payment and release it when both parties confirm.

"Contract" is misleading. It is not automatically a legal contract, it knows nothing of the outside world unless an **oracle** feeds it data, and a bug is executed as faithfully as a feature.

### Words you will meet
- **Gas**: the fee for computation, paid in ether.
- **Token**: an asset created by a contract.
- **Stablecoin**: a token meant to follow a currency; some have failed.
- **Layer 2**: networks that process transactions more cheaply and settle on Ethereum.

### Risks
Code errors, administrators who can change the rules, tokens without a real market, approvals that let a site take your tokens, and promised returns with no explained source. If you cannot say where the return comes from, it may come from the next depositor.`,
          exercise: "Look up a well-known contract on a block explorer. Identify its creator, number of transactions and whether the source is verified. Describe in five sentences what it does.",
        },
        {
          id: "crypto-security",
          title: "Security and scams",
          minutes: 50,
          objectives: ["Explain who controls coins on an exchange and in a wallet", "Recognise eight signs of a scam"],
          body: `Transactions cannot be reversed. There is no bank to call.

### Keys
Whoever has the **private key or recovery phrase** has the coins. On an exchange, the exchange holds them and you have a claim on it, and exchanges have failed or been hacked. With your own wallet, you alone are responsible for not losing the phrase.

### Never
- Share or photograph a recovery phrase, or type it into a website
- Trust support staff who contact you first
- Approve a transaction you do not understand

### Signs of a scam
1. Guaranteed or daily returns
2. Urgency and secrecy
3. A new online friend with an investment tip
4. "Pay a tax or fee to withdraw"
5. A celebrity video promising to double your coins
6. Commission for bringing people in
7. A platform missing from any regulator's list
8. A coach who shows wins but no complete record

### If it happens
Stop paying, since "recovery agents" are often a second scam. Keep evidence, tell your bank and report it to the police.

Basic hygiene helps everywhere: unique passwords, an authenticator app instead of SMS, and updated devices.`,
          exercise: "Secure your email account with a unique password and an authenticator app. Then find three online investment promises and match each with the signs on the list.",
        },
        {
          id: "crypto-morocco",
          title: "Moroccan rules on crypto",
          minutes: 40,
          objectives: ["Describe the legal situation and its uncertainty", "Set up a regular check of official sources"],
          body: `*Researched in December 2026 from press and legal commentary. This is not legal advice. Check the official sites before any decision.*

### Since 2017
Moroccan authorities warned publicly against virtual currencies in November 2017, and the Office des Changes stated that such transactions breach foreign-exchange rules. Press reports still describe them as contrary to those rules.

### The draft law
A draft law on crypto-assets, **no. 42.25**, would create a legal framework. According to commentary:
- the **AMMC** would authorise and supervise service providers;
- **Bank Al-Maghrib** would oversee stablecoins and be involved in authorisations;
- providers would need to be established in Morocco with minimum capital.

**We found no source confirming that it had been adopted.** In autumn 2026 it was still described as a draft, with adoption planned in the framework of the 2027 finance bill.

### What follows
- Do not assume that a platform may legally serve residents of Morocco because it accepts your registration.
- Online payment allowances are granted for defined purposes. Ask your bank or the Office des Changes; do not guess.
- A future law does not automatically settle past transactions.
- **Simulation needs no permission.** That is why this app offers paper trading only.

Use the regulation log in the crypto section to note each check, with its date and link.`,
          exercise: "Look for the current status of draft law 42.25 on the sites of the government, the AMMC, Bank Al-Maghrib and the Office des Changes. Record your findings with links in the regulation log.",
        },
      ],
      quiz: [
        q("What does a blockchain not guarantee?", ["That old entries are hard to change", "That blocks are linked", "That the information entered is true", "That transactions are signed"], 2, "It protects the record, not the truth of what was recorded."),
        q("A platform asks for a tax payment before you can withdraw. This is…", ["a typical scam", "normal procedure", "required by the AMMC", "a gas fee"], 0, "Real taxes are not paid to a platform to unlock a withdrawal."),
        q("Who controls coins held on an exchange?", ["You, through your password", "The blockchain", "The state", "The exchange, because it holds the keys"], 3, "You have a claim on the exchange, which can fail."),
        q("What did we find about draft law 42.25 in December 2026?", ["It banned all crypto for good", "No confirmation that it had been adopted", "It made every platform legal", "It was withdrawn"], 1, "It was still described as a draft, so its status must be checked."),
      ],
      resources: [
        { label: "Bitcoin white paper", url: "https://bitcoin.org/bitcoin.pdf" },
        { label: "Ethereum: learn", url: "https://ethereum.org/en/learn/" },
        { label: "Office des Changes", url: "https://www.oc.gov.ma/" },
        { label: "AMMC", url: "https://www.ammc.ma/" },
        { label: "Bank Al-Maghrib", url: "https://www.bkam.ma/" },
      ],
    },
    {
      id: "crypto-charts",
      title: "Markets and charts",
      level: "Intermediate",
      lessons: [
        {
          id: "crypto-structure",
          title: "Market structure and spot trading",
          minutes: 45,
          objectives: ["Read an order book and estimate slippage", "Explain why leverage destroys accounts"],
          body: `Crypto markets never close and are spread over many platforms, with uneven supervision.

### Order book
Buyers wait at the **bid**, sellers at the **ask**. A market order takes what is waiting, and a large one eats through several levels. The difference between the expected and the actual price is **slippage**.

### Spot
You buy the asset and own it. The most you can lose is what you paid. Everything in this app simulates **spot** trades.

### Why not leverage
With 10× leverage, a move of about 10% against you wipes out the position, and moves of 10% are ordinary in crypto. Positions are closed automatically at the worst moment, and fees are charged on the full size. We do not teach it and advise against it.

### Costs add up
A 0.1% fee on each side is 0.2% per round trip. Ten round trips a week for a year cost more than **100% of the average position** in fees alone. Trading less is a strategy.

### Fake activity
Reported volume can be inflated and small coins are easily manipulated. For practice, stay with BTC and ETH.`,
          exercise: "Look at a public BTC order book. Estimate the average price of a purchase of 1 BTC and of 50 BTC. Then calculate the yearly fees of trading 5 times a week at 0.1% per side.",
        },
        {
          id: "crypto-candles",
          title: "Candlestick patterns",
          minutes: 45,
          objectives: ["Read open, high, low and close from a candle", "Test one pattern on at least 30 cases"],
          body: `A candle summarises one period: **open, high, low, close**. The body shows open to close, and the wicks show the extremes.

### Common patterns
- **Doji**: open and close nearly equal; indecision.
- **Hammer**: long lower wick after a fall; sellers were pushed back.
- **Engulfing**: a body that covers the previous one; a change of control.

### What they really say
A pattern describes what happened. It becomes useful only with context (where in the trend, at which level, with what volume), and even then only as a change in odds.

### Beware of your eyes
We remember the hammers that worked. To be fair, define the pattern in numbers, for example "lower wick at least twice the body, after three falling closes", mark **every** case in a period, and count the results. Thirty cases are a minimum, and one success rate in one period still proves little.

Shorter time frames contain more noise. Start with daily candles.`,
          exercise: "Define one pattern in numbers. Find 30 consecutive cases on a daily BTC chart and record the result five days later. Compare with 30 random days.",
        },
        {
          id: "crypto-levels",
          title: "Support, resistance and trends",
          minutes: 45,
          objectives: ["Mark zones by a written rule", "Define a trend so that two people would agree"],
          body: `### Zones, not lines
**Support** is an area where buyers appeared before; **resistance** is where sellers did. Price rarely respects an exact number. Mark a zone only if the price turned there at least twice.

### Role change
When price breaks above resistance, that area often serves as support later. Many breaks fail, so wait for a close beyond the zone.

### Trend
- Up: higher highs and higher lows
- Down: lower highs and lower lows
- Otherwise: a range

A mechanical definition avoids debate: "up when the close is above the 50-day average and that average is rising".

### Look from far away first
Check the weekly chart, then the daily. A rise on the daily chart may be a pause in a weekly fall.

### The honest view
Lines are drawn by people who want an answer. Draw them **before** looking at what followed. Hide the right half of the chart, decide, then reveal it.`,
          exercise: "Hide the last six months of a daily chart. Mark zones and the trend by your written rule, then reveal the rest and count how many zones held, failed or were never touched.",
        },
        {
          id: "crypto-volume",
          title: "Volume and combining evidence",
          minutes: 40,
          objectives: ["Use volume to question a price move", "Write an entry rule with at most three conditions"],
          body: `Volume shows how much was traded. It measures participation.

### Reading it
- A break **with** high volume shows commitment.
- A break **without** it deserves suspicion.
- A price rising while volume shrinks may be losing support.
- Extreme volume after a long move can mark exhaustion.

In crypto, volume differs by platform and may be inflated, so compare a platform with its own past.

### Combining
Adding more indicators does not add information, because most are calculated from the same prices. Three that agree may be one opinion counted three times.

Use different **kinds** of evidence, three at most:
1. **Context**: the trend on a longer time frame
2. **Location**: a zone
3. **Trigger**: a precise event

### Beware of over-fitting
If you adjust ten settings until the past looks perfect, you have memorised the past. Keep some history aside, untouched, and test there once.`,
          exercise: "Write an entry rule with context, location and trigger. Apply it to one year of history, then once to a different year that you had not looked at. Compare the two results.",
        },
      ],
      quiz: [
        q("With 10× leverage, roughly which move against you ends the position?", ["50%", "10%", "100%", "25%"], 1, "A 10% move × 10 = the whole deposit."),
        q("Why is one successful hammer pattern not evidence?", ["Hammers are never right", "Charts are always false", "Volume is missing", "You need every case, including failures"], 3, "Memory selects the successes; counting all cases does not."),
        q("Three indicators based on the same prices agree. What do you have?", ["Close to one piece of evidence", "Three independent confirmations", "A guarantee", "A contradiction"], 0, "They share the same input."),
        q("What is slippage?", ["A platform fee", "A delay in settlement", "The gap between the expected and the actual price", "A type of order"], 2, "It grows with order size and thin markets."),
      ],
      resources: [
        { label: "CFTC: virtual currency risk advisories", url: "https://www.cftc.gov/LearnAndProtect/AdvisoriesAndArticles/understand_risks_of_virtual_currency.html" },
        { label: "CoinGecko: market data", url: "https://www.coingecko.com/" },
      ],
    },
    {
      id: "crypto-risk",
      title: "Risk, psychology and review",
      level: "Advanced",
      lessons: [
        {
          id: "crypto-rr",
          title: "Risk/reward ratios",
          minutes: 40,
          objectives: ["Calculate the break-even success rate of a ratio", "Calculate the expectancy of a method"],
          body: `### R as a unit
**R** is what you lose if the stop is hit. Entry 100, stop 95: R = 5. Target 115 gives +15, or **3R**.

### Break-even success rate
**1 ÷ (1 + reward/risk)**

| Reward : risk | Needed success rate |
|---|---|
| 1 : 1 | 50% |
| 2 : 1 | 33% |
| 3 : 1 | 25% |

Fees push all of these up.

### Expectancy
**(success rate × average win) − (failure rate × average loss)**

*Example:* 40% wins of 2R and 60% losses of 1R: 0.8 − 0.6 = **+0.2R** per trade before costs. With 50% wins of 0.8R: 0.4 − 0.5 = **−0.1R**. More frequent wins, and still a losing method.

### Traps
A ratio on paper means nothing if the target is unrealistic or if you move the stop. Measure the R you really achieved, not the R you planned. Even a positive expectancy in a simulation can be luck when there are only 20 trades.`,
          exercise: "Calculate the expectancy of 20 simulated trades from your journal. Then calculate it again after removing the best trade. What does the difference tell you?",
        },
        {
          id: "crypto-sizing",
          title: "Position sizing",
          minutes: 40,
          objectives: ["Calculate a position from risk and stop distance", "Show the effect of ten losses in a row at 1% and 10% risk"],
          body: `Position size decides whether a normal losing streak is an inconvenience or the end.

### The formula
**Quantity = (capital × risk per trade) ÷ (entry − stop)**

*Example:* capital 10,000, risk 1% = 100. Entry 50, stop 46: difference 4. Quantity = 25 units, a position of 1,250. If the stop is hit, you lose about 100, not 1,250.

### Streaks are normal
With a 50% success rate, seven losses in a row are likely to appear somewhere in a few hundred trades.

| Risk per trade | After 10 losses |
|---|---|
| 1% | −9.6% |
| 5% | −40% |
| 10% | −65% |

### Rules
- Decide the stop from the chart, **then** calculate the size, never the reverse.
- A stop is not a guarantee: the price can jump past it.
- Related positions add up. BTC and ETH often fall together, so two risks of 1% can act like 2%.
- In spot trading, never invest more than the cash you have.`,
          exercise: "Use the position calculator for three setups with different stop distances and compare the sizes. Then compute your capital after ten losses at 1%, 3% and 10%.",
        },
        {
          id: "crypto-psychology",
          title: "Trading psychology",
          minutes: 45,
          objectives: ["Name four biases with an example from your own behaviour", "Write rules that apply when you are upset"],
          body: `Most plans fail in execution. Feeling pressure is normal; the plan has to expect it.

### Four common biases
- **Fear of missing out**: buying because it already rose.
- **Loss aversion**: holding losers and selling winners early.
- **Revenge**: a larger trade to win back a loss.
- **Confirmation**: reading only what agrees with you.

### Put decisions before emotions
1. Write entry, stop, size and exit **before** the trade.
2. After two losses in a day, stop until tomorrow.
3. No new position within an hour of a strong emotion.
4. Limit screen time; alerts can watch for you.

### Simulation has a limit
Paper trading trains the process but not the fear, because the money is not real. Good simulated results are therefore an upper limit, not a forecast.

### A serious warning
If you hide losses, borrow, trade to escape stress or cannot stop, this is no longer learning. It resembles gambling addiction. Stop, tell someone you trust and speak to a professional.`,
          exercise: "For two weeks, write your emotion and its strength from 1 to 10 before each simulated trade. Compare the results of calm and tense trades.",
        },
        {
          id: "crypto-portfolio",
          title: "Portfolio management",
          minutes: 35,
          objectives: ["Set a maximum share for speculative assets", "Calculate a maximum drawdown"],
          body: `### Decide the ceiling first
The right question is: *if this went to zero, would my life change?* If yes, the share is too large. For many people the right amount is **none**, and that is a complete strategy. Learning 5% of your study time about crypto does not mean investing 5% of your money in it.

### Drawdown
The fall from a peak to the following low.
*Example:* 10,000 → 14,000 → 8,400 is a drawdown of 40%, even though the total loss from the start is only 16%. Ask whether you could live with it, because deep drawdowns are what make people sell at the bottom.

### False diversification
Ten coins are not ten different bets. They tend to fall together, and small coins usually fall further.

### Compare honestly
Compare your simulated result with simply holding BTC and with holding cash, after fees. If you do not beat the simple option, the extra work and risk had no reward.

### Rebalance by rule
Fix a date or a threshold, not a feeling.`,
          exercise: "Write down the maximum share of your wealth that speculative assets may ever have, and why. Calculate the drawdown of BTC between its highest and lowest close in the data you imported.",
        },
        {
          id: "crypto-journal",
          title: "Journals and strategy testing",
          minutes: 50,
          objectives: ["Keep a complete journal for 30 simulated trades", "Name three ways a backtest can mislead"],
          body: `Without records you have opinions about your trading. With records you have data.

### Journal each trade
Before: date, reason, entry, stop, target, size, emotion. After: result in R, whether you followed the plan, the mistake, the lesson.

**A good trade can lose and a bad one can win.** Judge the process: did you follow the plan?

### Weekly review
Count mistakes by type. Often one or two cause most of the losses, and removing a mistake is easier than finding a better signal.

### Backtesting
Apply an exact rule to historical prices. The tester in this app uses the signal from one close and trades at the **next** close, and charges fees, to avoid the most common illusions:

1. **Look-ahead**: using information not yet known at the time.
2. **Over-fitting**: settings adjusted until the past looks good.
3. **Missing costs**: fees, spread and slippage.
4. **Survivorship**: testing only coins that still exist.

A backtest can show that an idea is bad. It cannot show that it will work.`,
          exercise: "Test one rule on BTC with the strategy tester, with and without fees. Then keep the journal for 30 simulated trades and write a review with your most expensive mistake.",
        },
      ],
      quiz: [
        q("Reward is twice the risk. Which success rate breaks even before costs?", ["50%", "25%", "33%", "67%"], 2, "1 ÷ (1 + 2) = 33%."),
        q("Capital 20,000, risk 1%, entry 100, stop 90. What quantity?", ["20", "200", "2", "10"], 0, "200 ÷ 10 = 20 units."),
        q("Value goes 10,000 → 16,000 → 12,000. What is the drawdown?", ["20%", "40%", "60%", "25%"], 3, "4,000 ÷ 16,000 = 25%, measured from the peak."),
        q("What can a good backtest prove?", ["Future profit", "Nothing certain about the future; at best that the idea is not obviously bad", "That fees do not matter", "That the settings are optimal"], 1, "The past can refute an idea but not guarantee it."),
      ],
      resources: [
        { label: "ESMA: warnings to investors", url: "https://www.esma.europa.eu/investor-corner" },
        { label: "Investopedia: expectancy and risk", url: "https://www.investopedia.com/" },
      ],
    },
  ],
  projects: [
    { title: "Crypto watchlist", objective: "Follow BTC and ETH for 90 days with weekly notes." },
    { title: "Paper trading portfolio", objective: "Complete 30 simulated spot trades with a fixed 1% risk rule." },
    { title: "Strategy test", objective: "Test one precise rule on history, with fees, and compare it with holding." },
    { title: "Trading journal", objective: "Keep a complete journal for eight weeks and identify the most expensive mistake." },
    { title: "Performance and mistake review", objective: "Write a report with expectancy, drawdown and mistakes by type." },
  ],
  monetization: ["Knowledge first: this pillar has no income target, because trading income cannot be planned"],
};
