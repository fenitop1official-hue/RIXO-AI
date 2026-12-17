export type Candle={t:number;o:number;h:number;l:number;c:number};
export const intervalSeconds:Record<string,number>={'1min':60,'5min':300,'15min':900,'30min':1800,'1h':3600};
const avg=(a:number[])=>a.reduce((s,x)=>s+x,0)/a.length;
function ema(a:number[],n:number){const k=2/(n+1);let x=a[0];for(const v of a.slice(1))x=(v-x)*k+x;return x}
function features(a:Candle[]){
  const closes=a.map(x=>x.c), last=a[a.length-1], prev=a[a.length-2];
  const e9=ema(closes,9),e21=ema(closes,21),e50=ema(closes,50);
  let gain=0,loss=0;for(let i=a.length-14;i<a.length;i++){const d=closes[i]-closes[i-1];gain+=Math.max(d,0);loss+=Math.max(-d,0)}
  const rsi=gain===0&&loss===0?50:loss===0?100:100-100/(1+gain/loss);
  const macd=ema(closes,12)-ema(closes,26);
  const macds=closes.slice(-26).map((_,i)=>{const s=closes.slice(0,closes.length-25+i);return ema(s,12)-ema(s,26)});
  const macdSignal=ema(macds,9);
  const recent=closes.slice(-20),mid=avg(recent),sd=Math.sqrt(avg(recent.map(x=>(x-mid)**2)));
  const atr=avg(a.slice(-14).map((v,i)=>{const p=a[a.length-15+i];return Math.max(v.h-v.l,Math.abs(v.h-p.c),Math.abs(v.l-p.c))}));
  const support=Math.min(...a.slice(-21,-1).map(x=>x.l)),resistance=Math.max(...a.slice(-21,-1).map(x=>x.h));
  const vote=(positive:boolean,negative:boolean)=>positive?1:negative?-1:0;
  const rows=[
    {name:'EMA 9 / 21 / 50',value:e9>e21&&e21>e50?'Bullish stack':e9<e21&&e21<e50?'Bearish stack':'Mixed',vote:vote(e9>e21&&e21>e50,e9<e21&&e21<e50)},
    {name:'RSI (14)',value:rsi.toFixed(1),vote:vote(rsi>=52&&rsi<=70,rsi<=48&&rsi>=30)},
    {name:'MACD (12, 26, 9)',value:(macd-macdSignal).toPrecision(3),vote:vote(macd>macdSignal,macd<macdSignal)},
    {name:'Bollinger Bands',value:sd===0?'Flat':last.c>mid+2*sd?'Above upper':last.c<mid-2*sd?'Below lower':last.c>mid?'Above mid':'Below mid',vote:vote(last.c>mid&&last.c<=mid+2*sd,last.c<mid&&last.c>=mid-2*sd)},
    {name:'Price action',value:last.c>last.o&&last.c>prev.c?'Rising close':last.c<last.o&&last.c<prev.c?'Falling close':'Mixed',vote:vote(last.c>last.o&&last.c>prev.c,last.c<last.o&&last.c<prev.c)},
    {name:'Support / resistance',value:last.c>resistance?'Break above':last.c<support?'Break below':'Inside range',vote:vote(last.c>resistance,last.c<support)}
  ];
  const score=rows.reduce((s,r)=>s+r.vote,0), direction=score>=3?'UP':score<=-3?'DOWN':'NEUTRAL';
  return {rows,score,direction,atr,support,resistance,flat:atr===0};
}

export const SENSITIVITIES={conservative:3,balanced:2,exploratory:1} as const;
export type Sensitivity=keyof typeof SENSITIVITIES;
export type AnalysisProfile={direction:'UP'|'DOWN'|'NO TRADE';bias:'UP'|'DOWN'|'NEUTRAL';history:{sample:number;wins:number;ties:number;rate:number|null};historicalSupport:boolean;reason:string};
export function analyze(candles:Candle[],step:number){
  const f=features(candles),rawSign=f.score>0?1:f.score<0?-1:0;
  const sign=f.flat?0:rawSign;
  const bias:AnalysisProfile['bias']=sign>0?'UP':sign<0?'DOWN':'NEUTRAL';
  const historical:{score:number;outcome:number;flat:boolean}[]=[];
  if(sign)for(let i=79;i<candles.length-2;i++){
    const a=candles[i],b=candles[i+1],target=candles[i+2];
    if(b.t-a.t!==step||target.t-b.t!==step)continue;
    const old=features(candles.slice(0,i+1));
    historical.push({score:old.score,outcome:Math.sign(target.c-target.o),flat:old.flat});
  }
  const profiles={} as Record<Sensitivity,AnalysisProfile>;
  for(const mode of Object.keys(SENSITIVITIES) as Sensitivity[]){
    const threshold=SENSITIVITIES[mode];
    const qualifies=sign!==0&&Math.abs(f.score)>=threshold;
    let count=0,wins=0,ties=0;
    if(sign)for(const h of historical){
      if(h.flat||Math.sign(h.score)!==sign||Math.abs(h.score)<threshold)continue;
      count++;if(h.outcome===sign)wins++;else if(h.outcome===0)ties++;
    }
    const rate=count>=30?wins/count:null;
    const historicalSupport=qualifies&&rate!==null&&rate>=0.55;
    profiles[mode]={direction:qualifies?(sign>0?'UP':'DOWN'):'NO TRADE',bias,history:{sample:count,wins,ties,rate},historicalSupport,
      reason:f.flat?'No measurable volatility.':!sign?'Indicators have no directional majority.':!qualifies?'Weak directional bias; selected sensitivity threshold not met.':rate===null?'Directional bias found; fewer than 30 matching historical observations.':rate<0.55?'Directional bias found; historical hit rate is below the 55% research threshold.':'Directional bias found; descriptive historical threshold met. Not a validated win probability.'};
  }
  return {...profiles.balanced,profiles,score:f.score,indicators:f.rows,atr:f.atr,support:f.support,resistance:f.resistance};
}
