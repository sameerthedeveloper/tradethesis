import Link from 'next/link';
import ThesisDemo from './thesis-demo';
import './site.css';

const desk=[
 ['Backtest in plain words','“Backtest TCS, 10 shares, for a year.” Rules are ranked on past data, then checked on days they never saw.'],
 ['Day-trade ticket','Entry, stop, target, share count, risk limits and replayed odds, with charges counted.'],
 ['Superchart','Candles, indicators, drawing tools and your own watchlist.'],
 ['Strategy builder','Set rules, test them, copy them out as TradingView Pine Script.'],
 ['PDF report','Backtests and price analysis for one stock, in a file you can keep.'],
 ['Dashboard','Your stock, your watchlist and your paper positions on one screen.']
];
const steps=[['Say the idea','Type it the way you would tell a friend.'],['Test it','The app runs it on past prices and takes charges out of the result.'],['Read the verdict','Including when the answer is that it loses money.']];

export default function Landing(){
 return <main className="site landing">
  <header className="masthead">
   <span className="brand">TradeThesis</span>
   <nav><a href="#desk">What’s inside</a><a href="#limits">Limits</a><Link href="/login" className="btn small">Sign in</Link></nav>
  </header>

  <section className="hero">
   <p className="kicker">Paper trading research · Indian equities</p>
   <h1>Every trade is a thesis.<br/><em>Test yours first.</em></h1>
   <p className="lede">Write down why you would buy. See how that reason would have done, before any money is on it.</p>
   <div className="cta"><Link href="/login" className="btn">Open the lab</Link><a href="#try" className="btn ghost">Try one below</a></div>
  </section>

  <ThesisDemo/>

  <section id="desk" className="desk">
   <h2>What is on the desk</h2>
   <ul>{desk.map(([title,text])=><li key={title}><h3>{title}</h3><p>{text}</p></li>)}</ul>
  </section>

  <section className="steps">
   <h2>From hunch to verdict</h2>
   <ol>{steps.map(([title,text])=><li key={title}><h3>{title}</h3><p>{text}</p></li>)}</ol>
  </section>

  <section id="limits" className="limits">
   <h2>What it will not do</h2>
   <ul><li>Place a real order.</li><li>Predict a price.</li><li>Tell you what to buy.</li></ul>
   <p>Past results do not repeat on request. This is a practice tool, not investment advice.</p>
  </section>

  <footer className="colophon"><span className="brand">TradeThesis</span><p>Paper only. Private workspace.</p><Link href="/login">Sign in</Link></footer>
 </main>;
}
