// A readable name for a chat, worked out from its first message. No Claude call, so it costs nothing.
const skills={plan:'plan for next working day',nextday:'plan for tomorrow',tomorrow:'plan for tomorrow',report:'report',trade:'day-trade ticket',scan:'scan',entry:'entry',exit:'stop and target',size:'position size',risk:'risk check',odds:'odds',news:'news',analyst:'results',insiders:'insider deals',alerts:'price alert',broker:'paper order',help:'Help'};
const capital=s=>s.charAt(0).toUpperCase()+s.slice(1);
const cut=(s,max=48)=>s.length<=max?s:s.slice(0,s.lastIndexOf(' ',max-1)>20?s.lastIndexOf(' ',max-1):max-1).replace(/[,.;: ]+$/,'')+'…';
export function chatTitle(query){
 const text=String(query??'').replace(/\s+/g,' ').trim();
 if(!text)return 'New chat';
 const command=text.match(/^\/(?:india-)?([a-z]+)\b\s*(.*)$/i);
 if(command&&Object.hasOwn(skills,command[1].toLowerCase())){
  const name=command[1].toLowerCase(),rest=command[2];
  // Stock symbols are the words in the command that are not numbers, dates or settings.
  const stocks=rest.split(/[\s,]+/).filter(w=>/^[a-z][a-z0-9&-]{1,19}$/i.test(w)&&!/^(above|below|today|yesterday|clear|approve|cancel|flatten|status|capital|rs|inr)$/i.test(w)).map(w=>w.toUpperCase());
  return stocks.length?cut(stocks.join(', ')+' '+skills[name]):capital(skills[name]);
 }
 const test=text.match(/^back-?test\s+(?:(?:₹|rs\.?\s*)[\d,]+\s+(?:of|in|on)\s+)?(?:(?:NSE|BSE):)?([a-z][a-z0-9&-]{1,19})\b/i);
 if(test)return test[1].toUpperCase()+' backtest';
 const plain=text.replace(/^(?:(?:hey|hi|hello|please|pls|can you|could you|i want to|i need to|show me|tell me)\b[, ]*)+/i,'').replace(/[?.!]+$/,'');
 return cut(capital(plain||text));
}
