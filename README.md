# TradeThesis — Research Lab (Next.js v3)

A local, paper-only chat application for Indian cash equities. It cannot place orders.

## Install on your computer
One command on a Mac or Linux. It installs whatever is missing, then the app: [Homebrew](https://brew.sh), Node.js 22 or newer, Apple's command line tools (for the Mac menu bar icon) and Claude Code. Tools you already have are left alone. Homebrew may ask for your password.

```bash
curl -fsSL https://tradethesis.cogniheim.com/install.sh | bash
```

A chart icon appears in the menu bar: open the app, start or stop it, pick the AI, edit data keys, view the log, start at login, quit. It runs only on your computer (`127.0.0.1:3737`) and needs no login. On Linux there is no icon; use `~/.tradethesis/bin/tradethesis {open|start|stop|status|logs|keys|uninstall}`.

To skip Claude Code: `curl -fsSL https://tradethesis.cogniheim.com/install.sh | TRADETHESIS_NO_AI=1 bash`

Update by running the same command again. Your data (`~/.tradethesis/data`) and keys (`~/.tradethesis/keys.env`) are kept.

## Use your own AI
| AI | Set up once |
|---|---|
| Claude Code | install from https://claude.com/claude-code, run `claude`, sign in |
| ChatGPT | `npm install -g @openai/codex`, then `codex login` |

Pick one in the menu bar or in Settings. It runs under your own account. Without either, backtests, charts and tickets still work.

## Layout
```
apps/web        Next.js app: pages, API routes, login screen
packages/core   Trading logic: data, backtests, skills, reports
packages/auth   JWT sign-in
```
npm workspaces. Run everything from the top folder: `npm install`, `npm run dev`, `npm test`, `npm run build`.
`.env.local` and saved data (`.data/`) stay at the top.

## Sign-in (JWT)
Set all three to require a login. With none set, the app opens only on your own computer.

| Variable | Value |
|---|---|
| `AUTH_EMAIL` | your email |
| `AUTH_PASSWORD` | 10 characters or more |
| `AUTH_SECRET` | 32 characters or more; make one with `npm run secret` |

Sign-in gives an HS256 JWT valid for 7 days, kept in an HttpOnly cookie. Changing the password or secret signs everyone out. Signing out removes the cookie; a copied token stays valid until it expires. There is no public sign-up.

Scripts can ask for the token and send it as a header:
```bash
curl -X POST https://YOUR-SITE/api/login -H 'Content-Type: application/json' -d '{"email":"…","password":"…","token":true}'
curl https://YOUR-SITE/api/paper -H 'Authorization: Bearer TOKEN'
```

## Deploy on Vercel
1. Push this folder to a **private** GitHub repository.
2. In Vercel, import it and set **Root Directory** to `apps/web`.
3. Add the three `AUTH_` variables, plus `GROWW_TOTP_TOKEN` and `GROWW_TOTP_SECRET` for live data.
4. Deploy.

On Vercel, Claude Code features and Groww MCP are unavailable, and paper positions and alerts are temporary (they can reset at any time).

## Run on your Mac
1. Install Node.js 22 or newer. Unzip the folder and open it in VS Code.
2. In that folder run `npm ci`, then `npm run dev`.
3. Open <http://127.0.0.1:3000>. Start with Demo data; no credentials needed. The UI defaults to an editable example. Saved prompts are kept in the current browser, not uploaded.

For a production-mode check locally: `npm run build && npm start`. The application listens on loopback. Do not deploy this single-user build on a public interface; a phone cannot open your Mac’s loopback address.

## Groww data
Create `.env.local`, keep it private, and set `GROWW_TOTP_TOKEN` and `GROWW_TOTP_SECRET`. Restart the server. The server generates the TOTP code, requests an access token, and renews it after the daily 06:00 IST expiry. Groww may require daily approval on its API keys page. Alternatively set only `GROWW_ACCESS_TOKEN`; when it expires, update it and restart. See [Groww authentication](https://groww.in/trade-api/docs/curl).

Connect Groww MCP separately from **Settings** inside the app. It sends you through Groww’s OAuth/PKCE flow, requires Groww to accept this loopback redirect and dynamic client registration, and keeps the session in memory until disconnected or expired. Do not paste a Groww token into chat. Only supported read-only market quote tools can be called; order tools are never exposed. A compatible quote tool is required. This release has not completed OAuth against a live Groww account. The regular Groww candle API works independently of MCP.

## Claude Code (optional)
Without Claude, the local parser reads stock symbols, a share count or rupee budget (`10000Rs`, `₹5,000`), dates (`2025-09-01`, `10/12/2026`, `10th Dec`) or periods (`for a year`, `last 6 months`, `since March`, `this month`, `yesterday`) and a 5-minute-aligned IST window.

If Claude Code is installed at `~/.local/bin/claude` (override with `CLAUDE_BIN`) and signed in, the app can use it to read requests the parser cannot and to explain results. It runs with tools, MCP servers and settings disabled, without Groww credentials in its environment. Your request and the backtest summary are sent to Claude. Turn it off under **Connections**.

A single date ranks the strategies on the 60 days before it, then runs them on that day.

## Chat skills
Type these in the chat, or tap a button above the message box. Symbols are NSE; date is optional (default today).

| Command | Does |
|---|---|
| `/trade SPAL 10000` | Entry, stop, target, size, risk check and odds on one slip |
| `/scan SPAL, TCS` | Daily rules: 20-day breakout, bull flag, average reclaim, oversold |
| `/entry SPAL` | 15-minute opening-range breakout trigger |
| `/exit SPAL` | Midpoint stop, 2R target, flat by 15:00 |
| `/size SPAL 10000` | Shares allowed by 1% loss, 75% position and 10% cash buffer limits |
| `/risk SPAL 10000` | Pass or block (circuit limits are not checked) |
| `/odds SPAL 10000 10/12/2026` | 10,000 seeded replays from past sessions |

| `/news RELIANCE` | Google News headlines with positive / neutral / negative sentiment (judged by Claude Code, keyword fallback); gap-risk ones marked |
| `/analyst RELIANCE` | Latest quarterly results (Claude Code web search, with sources) |
| `/insiders RELIANCE` | Promoter trades, bulk and block deals (Claude Code web search) |
| `/alerts SPAL above 250` | Price alert, checked each minute while the app is open |
| `/broker SPAL 10000` | Paper ticket; fills only after `/broker approve`. `/broker flatten` closes. Never sends a real order |

Alerts and paper positions are stored in `.data/paper.json`. NSE blocks automated requests, so results and insider data come from web search instead of NSE feeds.

Charges are estimates. Groww daily candles may lack an opening price; it is then estimated from the previous close, so daily-strategy entries are approximate. The rules are a JavaScript port from [india-day-trader-skill](https://github.com/niftytrader36/india-day-trader-skill), MIT License, Copyright (c) 2026 Jake Schincariol and the india-day-trader-skill contributors.

## Strategy library
Open **Strategy library** in the sidebar. Pick a strategy, move the sliders, and it re-tests on daily Groww candles and compares with buy and hold. Included: time-series momentum, Connors RSI(2), Donchian breakout, moving average crossover, MACD crossover, Bollinger bounce, NR7. Each entry links its source and states how strong the evidence is; only momentum rests on a peer-reviewed study. Long only, signal on close, fill at next open, 0.15% cost per side. Large overnight falls near a clean ratio (1/2, 1/5 and so on) are treated as splits or bonuses and adjusted; dividends are not.

## Chat
Works like other chat assistants: Enter sends, Shift+Enter adds a line, `/` opens commands, ↑ recalls your last message, Esc stops. Edit or retry any message. With Claude Code on, you can ask questions and follow up (“now try TCS”). Up to 50 chats are saved in this browser's local storage.

Every skill card shows the same reading: each fact tagged positive, neutral or negative with a reason, filterable by colour. A losing replay history or a broken safety limit is never outvoted. While a request runs, the chat shows the step the server is on.

## Settings
Default capital, favourite stock, daily or intraday, data source, Claude on/off, connection status, backup and delete controls. Saved in this browser.

## Token usage
**Caveman mode** (Settings, on by default) asks Claude for terse prose, uses low effort on simple jobs and sends shorter chat history. News verdicts are remembered for a day and web research for six hours. Settings shows tokens used per feature, from Claude Code's own counts.

## Dashboard
Opens first: price chart for your favourite stock, paper positions and alerts, a sortable watchlist (shared with Superchart) and recent research. Cmd/Ctrl+B collapses the sidebar. Deleting a chat can be undone for a few seconds.

## PDF report
`/report RELIANCE` (or type `report on reliance`) runs all seven library strategies over three years, analyses price and trend, researches fundamentals on the web (Claude Code) and scores the week's news. **Download PDF** saves it as a file, generated in the browser.

## Typing in chat
Plain words work: `news on reliance`, `trade spal with 10k`, `tcs results`, `alert infy above 1300`, `news on it` (the last stock). A preview shows the command before you press Enter, with **Send as typed** to skip it. Stock names are suggested as you type (Tab accepts).

## Asking for details
If a prompt is missing something (`/trade`, `/news`, `/alerts SPAL`, `backtest`), a small form asks for it before running. The Superchart has its own prompt box that fills in the charted stock.

## Replay

Trade a past day candle by candle with paper money. Pick a stock or NIFTY, a date or a random "mystery day", and 1 or 5 minute candles. Play, pause, step, change speed; buy, sell, short; market, limit and stop orders; stop loss and target. On a NIFTY day you can add calls and puts. A scorecard at the end, with charges, is kept in your browser.

Keys: `Space` play/pause, `→` next candle, `B` buy, `S` sell.

## Nifty options

The option chain with open interest, volume, IV and Greeks; put/call ratio, max pain and the priced-in move; a range map showing the expected move, open-interest walls and your own guess; a plain-words explanation of any contract you point at; 12 ready-made strategies grouped by your view, or your own legs, with chance of profit, a payoff chart, what-if sliders for price, time and volatility, and net Greeks; and a ₹5,00,000 paper account.

**AI desk.** Ask for trade plans: each has an entry zone, stop loss, two targets and exit rules, with lots sized to the loss you set. You can also ask for levels on a trade you built, or whether to exit open positions. The app checks every level against live prices and hides plans that do not add up. A plan taken on paper is watched while the page is open: after target 1 the stop moves to entry, and it closes at the stop or target 2. These are AI suggestions for practice, not investment advice. Prices come from Groww; without keys they are calculated and marked "Simulated". Margin and charges are estimates. No real orders are sent.

## Live desk
Open **Live desk** in the sidebar. The price updates every 3 seconds (Groww quote snapshots, not a streaming feed), with a ticker tape of your watchlist and a 5-minute chart of the latest session. **Analyse** asks your AI to read the stock: stance, reasons, support and resistance (drawn on the chart), risks and this week’s headlines. You can ask follow-up questions. Under the chart, every 5-minute candle is read as it forms (shape, volume, breakouts, VWAP crosses). When it closes, all eleven analysis skills judge it (ticket, scan, entry, exit, size, risk, odds, news, results, insiders, alerts) using your default capital; tap the strip to see each verdict. Results and insider research need a web search, so they run only once you ask for Claude. Claude’s note takes all eleven into account. Switch on **Claude on every candle** for a one-line note each time a candle closes, or tap **Ask Claude** on any candle; each note uses tokens, so the switch starts off. The AI sees only the numbers and headlines the app sends it, and does not give buy or sell advice. Without Groww keys the prices are simulated and labelled so, and a demo candle closes every 20 seconds.

The desk keeps running while you use other sections, so your stock, analysis, candle notes and scroll position are there when you return. Analysis and candle results are also saved in this browser across refreshes. With **Claude on every candle** on, notes keep arriving (and using tokens) while you are in another section.

## Superchart
A full-screen chart for any NSE symbol: 5m to weekly timeframes, six chart types, moving averages, Bollinger bands, VWAP, volume, RSI and MACD, drawing tools (lines, ray, box, Fibonacci, measure), watchlist, technical reading and live price every 10 seconds. Layout and drawings are saved in this browser. It uses TradingView's Lightweight Charts, not TradingView's hosted Supercharts.

## Daily or intraday
The Strategy library and Strategy builder have a **Daily / Intraday** switch. Intraday tests on 5, 15 or 30-minute candles over 1-3 months: no buys from 14:45, everything sold by 15:15, 0.05% cost per side. The Pine Script includes the same square-off.

## Strategy builder
Strategies you build (in the builder or in chat) are saved to **My library** inside Strategy library, in this browser. Hand-edited ones are saved with the **Save** button.

Describe a strategy (or paste Pine Script) and Claude Code turns it into editable buy and sell conditions, or build them by hand. It backtests on daily Groww data and writes Pine Script v6 for TradingView. Ask for changes in words ("add a 5% stop") and undo them. The **Coach** tab explains how often each rule fires and searches one-change variations, choosing on the first 70% of the period and reporting results on the last 30%. Only the listed indicators are supported; anything else is reported, not guessed. Pasted code is never executed.

## Charts
All price and equity charts use TradingView's open-source [Lightweight Charts](https://github.com/tradingview/lightweight-charts) (Apache 2.0), drawing this app's own data. No TradingView account or external data is involved.

## What the app does
- Stock, share quantity or INR budget, historical dates, and optional IST intraday window from editable natural-language prompts.
- Curated rule-based strategies: opening-range breakout, 20-day closing-high breakout, 20-day moving average reclaim, previous-session 09:15–15:00 high breakout, and session VWAP reclaim. Request a supported name, or omit it to compare compatible presets. Unknown names ask for clarification instead of silently inventing rules. This release does not autonomously fetch or generate new strategy code from the web.
- Chronological calibration/holdout split, net P&L, win rate, sample size and drawdown. Calibration requires at least 10 trades to rank; results are not predictions.
- Timestamp scrubber and playback from the last available five-minute session in range, plus an interactive holdout quiz.
- Synthetic fixtures are explicitly labeled and never silently substituted for Groww. Model or broker output is not rendered as executable HTML.

Simulation uses the next available candle's opening price, fees and adverse slippage, and a conservative stop-first assumption when both levels are crossed. Daily strategies use 2% stop and 4% target with a ten-session limit. Intraday exits are no later than 15:00 IST. Backtests do not model guaranteed fills or account for corporate actions automatically. Default fee/slippage assumptions are 10/5 bps per side. Verify live data details and adjusted prices before using the results.

Strategy ideas adapted from the [India Day Trader docs](https://github.com/niftytrader36/india-day-trader-skill). No external strategy code is executed. Run `npm test` for regression tests.

## Second brain

Put an Obsidian-style vault in `second brain/` (or set `SECOND_BRAIN_DIR`) with Markdown pages under `wiki/`. The app shows them under **Second brain**, links them from charts, options, strategies and replay, and sends related pages to the AI in chat, the Live desk and the options desk. Only `wiki/` and `Trading Journal.md` are read. The folder is ignored by git.

## Database

Chats, strategies, drawings, paper trades and settings are saved to `.data/tradethesis.db`, a single SQLite file (Node 22.13 or newer; `ALGO_DATA_DIR` moves it). Every browser that opens the app shares it. To back it up, stop the app and copy the file. On Vercel the file is temporary, so the browser copy is the one that lasts.

## Plan tomorrow

`/nextday RELIANCE 25000` (or "plan for tomorrow reliance") after the close gives three supports and three resistances, a breakout entry and a dip entry, each with stop loss, target and share count. Levels come from swing highs and lows, today's range, the 20-day range and floor pivots. Position size risks 1% of capital.

## Auto trader (real money, off by default)

Sidebar → **Auto trader**. It runs one strategy, the opening-range breakout (long only, intraday), on up to 3 stocks you pick.

- **Order of events:** set limits → one full **dry run** day (real prices, pretend orders) → **live**.
- **Live needs all of:** Groww connected, `GROWW_ALLOW_LIVE_ORDERS=1` in `.env.local` (then restart), one finished dry-run day, and you typing `TRADE LIVE`. Arming lasts one day.
- **Hard limits in code** (settings can only tighten them): 1% risk per trade, 75% position cap, 3 trades a day, entries 09:30–14:45, stop loss placed the moment a buy fills (if it cannot be placed, the shares are sold and trading halts), sell everything by 15:00, daily loss limit, halt after 3 errors or any order it cannot confirm.
- **Panic button** sells everything and stops. State is saved in `.data/algo.json`.
- It runs inside this app, so the app must stay running on an awake, online computer. If it stops, orders already at Groww stay there.
- The order fields follow Groww's published Trade API (`/v1/order/create`, `MIS`, `SL_M`). They have not yet been tested against a live Groww account. Run the dry run, then start live with a small capital.
