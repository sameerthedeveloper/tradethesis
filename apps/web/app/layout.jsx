import {Instrument_Sans,Instrument_Serif,IBM_Plex_Mono} from 'next/font/google';
import './globals.css';
import './theme.css';
// Downloaded once at build time and served by this app; the browser never contacts Google.
const sans=Instrument_Sans({subsets:['latin','latin-ext'],variable:'--sans'});
const serif=Instrument_Serif({subsets:['latin','latin-ext'],weight:'400',style:['normal','italic'],variable:'--serif'});
const mono=IBM_Plex_Mono({subsets:['latin','latin-ext'],weight:['400','500','600','700'],variable:'--mono'});
export const metadata={title:'TradeThesis — Research Lab',description:'Conversational paper trading research, holdout testing and timestamp replay.'};
export default function Layout({children}){return <html lang="en" className={`${sans.variable} ${serif.variable} ${mono.variable}`}><body>{children}</body></html>;}
