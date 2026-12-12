// Which notes go with what the app is showing. No server imports: the browser uses this too.
// First match wins a place, so the specific patterns come before the general ones.
const table=[
 [/head.and.shoulders/i,'head-and-shoulders'],
 [/double (top|bottom)|triple/i,'double-and-triple-tops-and-bottoms'],
 [/\bflag|pennant/i,'flags-and-pennants'],
 [/triangle|narrow.range|\bnr7\b/i,'triangles'],
 [/hammer|hanging man/i,'candlestick-hammer-hanging-man'],
 [/engulf|dark.cloud|piercing/i,'candlestick-engulfing-and-cloud-cover'],
 [/doji/i,'candlestick-doji-patterns'],
 [/shooting star|morning star|evening star/i,'candlestick-star-patterns'],
 [/harami|tweezer/i,'candlestick-harami-tweezers-belthold'],
 [/candle/i,'japanese-candlesticks'],
 [/\brsi\b|oversold|overbought/i,'relative-strength-index'],
 [/\bmacd\b/i,'macd'],
 [/bollinger/i,'bollinger-bands'],
 [/golden cross|death cross|(50|200).(bar|day) average/i,'golden-cross-death-cross'],
 [/moving average|\b[se]ma\b|average|crossover|\bvwap\b/i,'moving-averages'],
 [/momentum|rate of change/i,'rate-of-change'],
 [/breakout|donchian|opening range|support|resistance|previous.day high/i,'support-and-resistance'],
 [/volume|open interest|put.call|max pain/i,'volume-and-open-interest'],
 [/\bgap\b/i,'price-gaps'],
 [/trend/i,'trend'],
 [/volatil|\biv\b/i,'implied-volatility'],
 [/delta|theta|vega|gamma|greek/i,'options-greeks'],
 [/straddle|strangle|condor|butterfly|credit spread|bull put|bear call/i,'options-strategies-volatility-and-advanced'],
 [/long (call|put)|(bull call|bear put) spread|covered call|protective put|collar/i,'options-strategies-income-and-directional'],
 [/position siz|how many shares|capital|1% loss/i,'position-sizing-formulas-and-drawdown-math'],
 [/stop|risk|reward|target|safety/i,'money-management'],
 [/fundamental|p\/e|valuation|quarterly|revenue|profit|debt|return on equity/i,'financial-ratios-and-valuation-metrics']
];
export const topicsFor=(text,max=3)=>[...new Set(table.filter(([pattern])=>pattern.test(text)).map(([,slug])=>slug))].slice(0,max);
