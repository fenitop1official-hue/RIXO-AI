export const CATALOGS = {
  forex: {route:'forex_pairs',label:'Forex'},
  crypto: {route:'cryptocurrencies',label:'Crypto'},
  stocks: {route:'stocks',label:'Stocks'},
  etfs: {route:'etfs',label:'ETFs'},
  funds: {route:'funds',label:'Funds'},
  commodities: {route:'commodities',label:'Commodities'},
  bonds: {route:'bonds',label:'Fixed income'},
  search: {route:'symbol_search',label:'Search all instruments'}
} as const;
export type Catalog=keyof typeof CATALOGS;
export type Asset={symbol:string;name:string;exchange?:string;mic?:string;category:string;plan?:string};
export const QUICK_ASSETS:Asset[]=['EUR/USD','AUD/JPY','USD/JPY','EUR/JPY','GBP/USD','CAD/JPY','USD/CAD'].map(symbol=>({symbol,name:symbol,category:'forex'}));
export const symbolIsValid=(x:unknown):x is string=>typeof x==='string'&&x.length>=1&&x.length<=80&&/^[\p{L}\p{N}.\-/_:^= +%&]+$/u.test(x);
export const exchangeIsValid=(x:unknown):x is string=>typeof x==='string'&&x.length<=90&&/^[\p{L}\p{N} .\-_/()&]+$/u.test(x);
export function normalizeCatalog(raw:any,category:string):Asset[]{
  const rows=Array.isArray(raw?.data)?raw.data:Array.isArray(raw?.result?.list)?raw.result.list:Array.isArray(raw?.data?.list)?raw.data.list:Array.isArray(raw)?raw:null;
  if(!rows)return [];
  const normalized:Asset[]=[];
  for(const r of rows){
    if(!r||!symbolIsValid(r.symbol))continue;
    const symbol=r.symbol.trim();if(!symbol)continue;
    const label=r.name||r.instrument_name||[r.currency_base,r.currency_quote].filter(Boolean).join(' / ')||symbol;
    const base={symbol,name:String(label).slice(0,150),mic:typeof r.mic_code==='string'&&/^[A-Z0-9]{4}$/.test(r.mic_code)?r.mic_code:undefined,category,plan:typeof r.access?.plan==='string'?r.access.plan.slice(0,50):undefined};
    const exchanges=category==='crypto'&&Array.isArray(r.available_exchanges)&&r.available_exchanges.length?r.available_exchanges.filter(exchangeIsValid):[r.exchange];
    for(const e of exchanges.length?exchanges:[undefined]){
      normalized.push({...base,exchange:exchangeIsValid(e)?e:undefined});
    }
  }
  return Array.from(new Map(normalized.map(a=>[[a.symbol,a.exchange,a.mic].join('|'),a])).values());
}
