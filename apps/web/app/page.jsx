import {ThemeToggle} from './theming';
import Link from 'next/link';
import ThesisDemo from './thesis-demo';
import InstallCommand from './install-command';
import MenuMock from './menu-mock';
import './site.css';

const tape=['/trade TCS 10000','Backtest TCS, 10 shares, for a year','/news INFY','/scan HCLTECH, SUNPHARMA, TCS','/report HINDUNILVR','/odds ONGC 25000','/alerts INFY above 1900'];
const desk=[
 ['wide','Ask in plain words','“Backtest TCS, 10 shares, for a year.” Rules are ranked on past data, then checked on days they never saw.','Backtest TCS, 10 shares, for a year.'],
 ['','Day-trade ticket','Entry, stop, target, share count and risk limits, with charges counted.','/trade TCS 10000'],
 ['','Superchart','Candles, indicators, drawing tools and your own watchlist.','TCS · 15m'],
 ['wide','Strategy builder','Set rules, test them, copy them out as TradingView Pine Script.','//@version=6'],
 ['wide','A report you can keep','Backtests, price analysis, fundamentals and news for one stock, in one PDF.','/report TCS']
];
const steps=[
 ['Paste the command','Open Terminal, paste, press return. It downloads and builds the app on your computer.'],
 ['Find the icon','A small chart appears in your menu bar. Click it to open the lab.'],
 ['Bring your AI','Already signed in to Claude Code or ChatGPT’s Codex? It is picked up. No new subscription.']
];

const halal=[
 ['Allah has permitted trade and has forbidden interest.','Quran 2:275'],
 ['Give full measure when you measure, and weigh with an even balance.','Quran 17:35'],
 ['Do not consume one another’s wealth unjustly, but trade by mutual consent.','Quran 4:29'],
 ['Whoever cheats us is not one of us.','Hadith, Sahih Muslim']
];

export default function Landing(){
 return <main className="site landing">
  <header className="masthead">
   <span className="brand">TradeThesis</span>
   <nav><a href="#try">Try it</a><a href="#desk">Inside</a><a href="#install">Install</a><ThemeToggle className="theme-toggle"/><Link href="/login" className="btn small">Sign in</Link></nav>
  </header>

  <section className="hero">
   <div>
    <p className="kicker">Paper trading lab for NSE · runs on your computer</p>
    <h1>Every trade<br/>is a thesis.<br/><em>Test yours.</em></h1>
    <p className="lede">Say why you would buy. See how that reason would have done, before any money is on it.</p>
    <InstallCommand/>
    <p className="needs">macOS or Linux · Node 22 or newer · free</p>
   </div>
   <MenuMock/>
  </section>

  <div className="tape" aria-hidden="true"><div>{[...tape,...tape].map((t,i)=><span key={i}>{t}</span>)}</div></div>

  <section className="try">
   <h2>Pick a thesis.<br/><em>Watch it get judged.</em></h2>
   <ThesisDemo/>
  </section>

  <section id="desk" className="desk">
   <h2>What is on the desk</h2>
   <ul>{desk.map(([size,title,text,sample])=><li key={title} className={size}><code>{sample}</code><h3>{title}</h3><p>{text}</p></li>)}</ul>
  </section>

  <section className="yours">
   <h2>Your computer.<br/>Your AI.<br/>Your keys.</h2>
   <div>
    <p>The lab runs on your own machine. Chats and strategies stay in your browser. It talks to Claude Code or ChatGPT through the sign-in you already have.</p>
    <ul><li>Claude Code</li><li>ChatGPT</li><li>or no AI at all</li></ul>
   </div>
  </section>

  <section className="halal" aria-labelledby="halal-h">
   <h2 id="halal-h">Trade clean.<br/><em>Earn clean.</em></h2>
   <figure className="halal-lead"><blockquote>The truthful, trustworthy merchant will be with the prophets, the truthful, and the martyrs.</blockquote><figcaption>Hadith, Jami at-Tirmidhi 1209</figcaption></figure>
   <ul>{halal.map(([q,s])=><li key={s}><blockquote>{q}</blockquote><cite>{s}</cite></li>)}</ul>
   <p>Practice with halal values in mind: no interest, no cheating, honest risk. Quotes are paraphrased from English translations.</p>
  </section>

  <section id="install" className="steps">
   <h2>Three steps, a few minutes</h2>
   <ol>{steps.map(([title,text])=><li key={title}><h3>{title}</h3><p>{text}</p></li>)}</ol>
   <InstallCommand/>
  </section>

  <section id="limits" className="limits">
   <h2>What it will not do</h2>
   <ul><li>Place a real order.</li><li>Predict a price.</li><li>Tell you what to buy.</li></ul>
   <p>Past results do not repeat on request. This is a practice tool, not investment advice.</p>
  </section>

  <footer className="colophon"><span className="brand">TradeThesis</span><p>Paper only. Made for learning.</p><a href="https://github.com/sameerthedeveloper/tradethesis">GitHub</a></footer>
 </main>;
}
