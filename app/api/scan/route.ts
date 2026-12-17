import { analyze, Candle, intervalSeconds } from '../../../lib/market';
import {symbolIsValid,exchangeIsValid} from '../../../lib/catalog';
import {BOT_CONFIG} from '../../../lib/bot-config';
export const dynamic = 'force-dynamic';

const fail = (error:string,status=400,now=Date.now()) => Response.json({error,now},{status,headers:{'Cache-Control':'no-store'}});
export async function POST(request:Request) {
  if(BOT_CONFIG.mode==='demo')return fail('Random demo does not access live market data.',403);
  try {
    const body = await request.json() as {symbol?:unknown;interval?:unknown;key?:unknown;exchange?:unknown;mic?:unknown};
    const symbol = typeof body.symbol==='string'?body.symbol.trim():'';
    const exchange=body.exchange==null||body.exchange===''?'':body.exchange;
    const mic=body.mic==null||body.mic===''?'':body.mic;
    const interval = String(body.interval || '');
    if(!symbolIsValid(symbol)||!Object.hasOwn(intervalSeconds,interval)||typeof exchange!=='string'||(exchange&&!exchangeIsValid(exchange))||typeof mic!=='string'||(mic&&!/^[A-Z0-9]{4}$/.test(mic)))return fail('Choose a supported asset, exchange and timeframe.');
    const key = (process.env.TWELVE_DATA_API_KEY||'').trim() || (typeof body.key==='string'?body.key.trim():'');
    if(!key || key.length>256 || !/^[A-Za-z0-9_-]+$/.test(key)) return fail('Connect your own Twelve Data API key in Settings.',401);
    const url = new URL('https://api.twelvedata.com/time_series');
    for (const [k,v] of Object.entries({symbol,interval,outputsize:'500',timezone:'UTC',order:'asc',apikey:key})) url.searchParams.set(k,v);
    if(mic)url.searchParams.set('mic_code',mic); else if(exchange)url.searchParams.set('exchange',exchange);
    let upstream:Response;
    try { upstream = await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(18000)}); } catch { return fail('Market data provider could not be reached. Try again shortly.',503); }
    let data:any;
    try { data=await upstream.json(); } catch { return fail('Market data provider returned an unreadable response.',502); }
    if(!upstream.ok || data.status==='error' || !Array.isArray(data.values)) {
      const code = Number(data.code || upstream.status);
      if(code===401 || code===403) return fail('API key rejected or this endpoint is not included in your plan.',401);
      if(code===429) return fail('Twelve Data API quota exhausted. Wait until your credits reset.',429);
      return fail('Twelve Data did not return candle data for this pair. Check your API plan and market availability.',502);
    }
    if (data.meta?.symbol && String(data.meta.symbol).toUpperCase()!==symbol.toUpperCase()) return fail('Provider returned an unexpected instrument.',502);
    if (data.meta?.interval && data.meta.interval!==interval) return fail('Provider returned an unexpected timeframe.',502);
    if(mic&&data.meta?.mic_code&&String(data.meta.mic_code).toUpperCase()!==mic)return fail('Provider returned an unexpected exchange identifier.',502);
    if(exchange&&!mic&&data.meta?.exchange&&String(data.meta.exchange).toLowerCase()!==exchange.toLowerCase())return fail('Provider returned an unexpected exchange.',502);
    const sec=intervalSeconds[interval], step=sec*1000, now=Date.now();
    const map = new Map<number,Candle>();
    for (const v of data.values) {
      const t=Date.parse(String(v.datetime).replace(' ','T')+'Z');
      const o=Number(v.open),h=Number(v.high),l=Number(v.low),c=Number(v.close);
      if(Number.isFinite(t) && t+step<=now && [o,h,l,c].every(x=>Number.isFinite(x)&&x>0) && h>=Math.max(o,c,l) && l<=Math.min(o,c,h)) map.set(t,{t,o,h,l,c});
    }
    const candles=Array.from(map.values()).sort((a,b)=>a.t-b.t);
    if(candles.length<100) return fail('Not enough verified historical candles. At least 100 are required.',422,now);
    const latest=candles[candles.length-1];
    const active=Math.floor((now-latest.t)/step)*step+latest.t;
    if(latest.t!==active-step) return fail('Latest closed candle is missing or stale. Market may be closed or data may be delayed. No signal issued.',422,now);
    const result=analyze(candles,step);
    return Response.json({symbol,exchange,mic,interval,now,latest,entryAt:active+step,expiresAt:active+step*2,source:'Twelve Data',candles:candles.slice(-55),...result},{headers:{'Cache-Control':'no-store'}});
  } catch {return fail('Analysis could not be completed. Check your connection and retry.',500);}
}
