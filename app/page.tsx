'use client';
import {useEffect,useRef,useState} from 'react';
import type {AnalysisProfile,Sensitivity} from '../lib/market';
import {ScanCache} from '../lib/scan-cache';
import {BOT_CONFIG} from '../lib/bot-config';
import {CATALOGS,Catalog,Asset,QUICK_ASSETS} from '../lib/catalog';
import DemoPage from './demo-page';
import {Activity,ArrowDownRight,ArrowUpRight,BarChart3,CheckCircle2,ChevronDown,Clock3,Globe2,KeyRound,LockKeyhole,RefreshCw,Settings,ShieldCheck,Signal,Wallet,TriangleAlert,X,ScanLine} from 'lucide-react';
const pairs=['EUR/USD','AUD/JPY','USD/JPY','EUR/JPY','GBP/USD','CAD/JPY','USD/CAD'];
const times=[['1min','1 min'],['5min','5 min'],['15min','15 min'],['30min','30 min'],['1h','1 hour']];
const duration:Record<string,number>={'1min':60000,'5min':300000,'15min':900000,'30min':1800000,'1h':3600000};
const zones=Array.from({length:53},(_,i)=>i*30-720).concat([345,525,765]).sort((a,b)=>a-b);
const zoneLabel=(n:number)=>'UTC'+(n<0?'-':'+')+String(Math.floor(Math.abs(n)/60)).padStart(2,'0')+':'+String(Math.abs(n)%60).padStart(2,'0');
const timeLabel=(n:number,z:number,full=false)=>new Date(n+z*60000).toISOString().slice(full?0:11,19).replace('T',' ');
const durationLabel=(n:number)=>String(Math.floor(n/60000)).padStart(2,'0')+':'+String(Math.floor(n/1000)%60).padStart(2,'0');
const price=(n:number,s:string)=>n.toFixed(s.endsWith('JPY')?3:5);
type Candle={t:number;o:number;h:number;l:number;c:number};
type Result={symbol:string;exchange?:string;mic?:string;interval:string;now:number;latest:Candle;entryAt:number;expiresAt:number;candles:Candle[];direction:string;bias:string;score:number;indicators:{name:string;value:string;vote:number}[];atr:number;support:number;resistance:number;history:{sample:number;wins:number;ties:number;rate:number|null};reason:string;profiles:Record<Sensitivity,AnalysisProfile>;scanMode?:Sensitivity};
function Candles({data,symbol,zone}:{data:Candle[],symbol:string,zone:number}){
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const canvas=ref.current;if(!canvas)return;
    const draw=()=>{const w=canvas.clientWidth,h=canvas.clientHeight,dpr=window.devicePixelRatio||1;canvas.width=w*dpr;canvas.height=h*dpr;const ctx=canvas.getContext('2d');if(!ctx)return;ctx.scale(dpr,dpr);
      const left=12,right=w-65,top=16,bottom=h-30;
      ctx.font='11px ui-monospace, monospace';ctx.lineWidth=1;
      const max=data.length?Math.max(...data.map(x=>x.h)):1,min=data.length?Math.min(...data.map(x=>x.l)):0,padding=(max-min||max*.001)*.08,hi=max+padding,lo=min-padding;
      const y=(v:number)=>top+(hi-v)/(hi-lo)*(bottom-top);
      for(let i=0;i<=4;i++){const py=top+(bottom-top)*i/4;ctx.strokeStyle='#233141';ctx.setLineDash([3,5]);ctx.beginPath();ctx.moveTo(left,py);ctx.lineTo(right,py);ctx.stroke();if(data.length){ctx.fillStyle='#8294a9';ctx.fillText(price(hi-(hi-lo)*i/4,symbol),right+6,py+4)}}
      ctx.setLineDash([]);
      if(!data.length)return;
      const rows=data.slice(-Math.min(data.length,Math.floor((right-left)/5))),step=(right-left)/rows.length;
      rows.forEach((c,i)=>{const x=left+step*(i+.5);ctx.strokeStyle=ctx.fillStyle=c.c>=c.o?'#36dba2':'#ff747f';ctx.beginPath();ctx.moveTo(x,y(c.h));ctx.lineTo(x,y(c.l));ctx.stroke();ctx.fillRect(x-Math.min(4,step*.32),Math.min(y(c.o),y(c.c)),Math.min(8,step*.64),Math.max(1,Math.abs(y(c.o)-y(c.c))))});
      ctx.fillStyle='#8294a9';const indices=[0,Math.floor(rows.length/2),rows.length-1];indices.forEach((i,j)=>{ctx.textAlign=j===0?'left':j===2?'right':'center';ctx.fillText(timeLabel(rows[i].t,zone).slice(0,5),left+(right-left)*(j/2),h-9)});
    };
    draw();const obs=new ResizeObserver(draw);obs.observe(canvas);return()=>obs.disconnect();
  },[data,symbol,zone]);
  return <div className="chart"><canvas ref={ref} aria-label={data.length?'Candlestick chart of verified completed candles':'No market data loaded'}/>{!data.length&&<div className="chart-empty"><BarChart3 size={30}/><strong>Waiting for market data</strong><span>Generate a scan to load real candles.</span></div>}</div>
}
export default function Home(){return BOT_CONFIG.mode==='demo'?<DemoPage/>:<RealPage/>}
function RealPage(){
  const [pair,setPair]=useState(pairs[0]),[tf,setTf]=useState('1min'),[zone,setZone]=useState(480);
  const [asset,setAsset]=useState<Asset>(QUICK_ASSETS[0]);
  const [catalogOpen,setCatalogOpen]=useState(false),[catalog,setCatalog]=useState<Catalog>('forex'),[query,setQuery]=useState(''),[catalogRows,setCatalogRows]=useState<Asset[]>([]),[catalogPage,setCatalogPage]=useState(1),[catalogNext,setCatalogNext]=useState(false),[catalogBusy,setCatalogBusy]=useState(false),[catalogError,setCatalogError]=useState(''),[catalogLoaded,setCatalogLoaded]=useState(false);
  const [key,setKey]=useState(''),[serverKey,setServerKey]=useState(false),[settings,setSettings]=useState(false);
  const [result,setResult]=useState<Result|null>(null),[history,setHistory]=useState<Result[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(false);
  const [sensitivity,setSensitivity]=useState<Sensitivity>('balanced'),[cacheHit,setCacheHit]=useState(false),[savedRequests,setSavedRequests]=useState(0);
  const cache=useRef(new ScanCache<Result>()),keyVersion=useRef(0),scanLock=useRef(false);
  const changeKey=(k:string)=>{if(k!==key){keyVersion.current++;cache.current.clear();setResult(null);setHistory([]);setCacheHit(false);setSavedRequests(0);setKey(k)}};
  const [now,setNow]=useState(0),[synced,setSynced]=useState(false);const offset=useRef(0);
  useEffect(()=>{let alive=true;const sync=async()=>{try{const start=Date.now();const r=await fetch('/api/clock',{cache:'no-store'});if(!r.ok)throw Error();const d=await r.json() as {now:number;configured:boolean};if(!alive)return;offset.current=d.now-(start+Date.now())/2;setNow(Date.now()+offset.current);setServerKey(d.configured);setSynced(true);}catch{if(alive)setSynced(false)}};sync();const ticker=setInterval(()=>setNow(Date.now()+offset.current),250);const polling=setInterval(sync,60000);return()=>{alive=false;clearInterval(ticker);clearInterval(polling)}},[]);
  const current=result&&result.symbol===pair&&result.interval===tf?result:null;
  const expired=!!current&&now>=current.entryAt;
  const profile=current?.profiles?.[sensitivity];
  const chooseAsset=(a:Asset)=>{setAsset(a);setPair(a.symbol);setResult(null);setError('');setCatalogOpen(false)};
  const loadCatalog=async(page=1)=>{if(catalogBusy)return;if(!key&&!serverKey){setSettings(true);setCatalogError('Enter your API key in Settings first.');return}setCatalogBusy(true);setCatalogError('');setCatalogLoaded(false);setCatalogRows([]);try{const r=await fetch('/api/catalog',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({category:catalog,page,query,key})});const d=await r.json() as {assets:Asset[];page:number;hasNext:boolean;error?:string};if(!r.ok)throw Error(d.error||'Catalog failed');setCatalogRows(d.assets);setCatalogPage(d.page);setCatalogNext(d.hasNext);setCatalogLoaded(true)}catch(e){setCatalogError(e instanceof Error?e.message:'Could not load catalog')}finally{setCatalogBusy(false)}};
  const count=now?durationLabel(Math.max(0,(Math.floor(now/duration[tf])+1)*duration[tf]-now)):'--:--';
  async function scan(){
    if(scanLock.current||loading)return;
    if(!serverKey&&!key){setSettings(true);setError('Connect your free Twelve Data API key before scanning.');return}
    const id=JSON.stringify([pair,tf,asset.exchange||'',asset.mic||'']), at=Date.now()+offset.current, keyRev=keyVersion.current;
    const existing=cache.current.read(id,at);
    if(existing){setError('');setResult(existing);setCacheHit(true);setSavedRequests(n=>n+1);return}
    const hold=cache.current.blocked(id,at);
    if(hold){setError(hold.message+' Retry in '+Math.ceil((hold.until-at)/1000)+'s. No additional request sent.');setSavedRequests(n=>n+1);return}
    scanLock.current=true;setLoading(true);setError('');setResult(null);setCacheHit(false);
    let status=0;
    try{const r=await fetch('/api/scan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({symbol:pair,interval:tf,key,exchange:asset.exchange,mic:asset.mic})});status=r.status;const d=await r.json() as Result & {error?:string};
      if(d.now){offset.current=d.now-Date.now();setNow(Date.now()+offset.current);setSynced(true)}
      if(keyRev!==keyVersion.current)return;
      if(!r.ok)throw Error(d.error||'Scan failed');
      const captured={...d,scanMode:sensitivity};cache.current.save(id,captured);setResult(captured);setHistory(h=>[captured,...h].slice(0,12));
    }catch(e){if(keyRev===keyVersion.current){const message=e instanceof Error?e.message:'Scan failed. Please retry.';cache.current.hold(id,status,Date.now()+offset.current,message);setError(message)}}
    finally{scanLock.current=false;setLoading(false)}
  }
  const tone=profile?.bias==='UP'?'up':profile?.bias==='DOWN'?'down':'neutral';
  const directionLabel=(p:AnalysisProfile)=>p.direction==='UP'?'UP / CALL BIAS':p.direction==='DOWN'?'DOWN / PUT BIAS':p.bias!=='NEUTRAL'?p.bias+' · WEAK BIAS':'NO TRADE';
  const configured=serverKey||!!key;
  return <div className="shell">
    <header className="topbar">
      <div className="brand"><div className="logo"><Activity size={29} strokeWidth={2.6}/></div><div><h1>{BOT_CONFIG.name}</h1><p>Market intelligence terminal</p></div></div>
      <div className="top-actions"><div className="clock"><Clock3 size={16}/><div><strong>{now?timeLabel(now,zone):'--:--:--'}</strong><span>{zoneLabel(zone)} · {synced?'Server synced':'Device time'}</span></div></div><button className="icon-button" onClick={()=>setSettings(true)} title="API settings" aria-label="API settings"><Settings size={21}/></button></div>
    </header>
    <main>
      <div className="intro"><div><div className="eyebrow"><Signal size={14}/> REAL MARKET · RESEARCH MODE</div><h2>Market scanner</h2><p>Analyze verified market candles and assess the next upcoming candle.</p></div><div className={'connection '+(configured?'connected':'')}><span className="dot"/>{configured?'API key configured':'API not connected'}</div></div>
      <div className="layout">
        <section className="left">
          <div className="panel scan-panel">
            <div className="panel-heading"><h3><ScanLine size={20}/> New market scan</h3><span className="small-tag">ON DEMAND</span></div>
            <label>Asset · quick Forex pairs</label>
            <div className="pair-grid">{pairs.map(p=><button disabled={loading} className={'pair '+(pair===p?'selected':'')} key={p} onClick={()=>chooseAsset(QUICK_ASSETS.find(a=>a.symbol===p)!)}><span className="pair-symbol">{p.split('/')[0].slice(0,2)}<span>{p.split('/')[1].slice(0,2)}</span></span><strong>{p}</strong>{pair===p&&<CheckCircle2 className="check" size={15}/>}</button>)}</div>
            <div className="selected-asset"><div><span>Selected asset</span><strong>{asset.symbol}{asset.exchange?' · '+asset.exchange:''}</strong></div><button className="browse" disabled={loading} onClick={()=>setCatalogOpen(true)}>Browse assets</button></div>
            <label>Timeframe</label><div className="segmented">{times.map(([v,t])=><button disabled={loading} key={v} className={tf===v?'active':''} onClick={()=>{setTf(v);setError('')}}>{t}</button>)}</div>
            <label htmlFor="sensitivity">Signal sensitivity</label><div className="select-wrap"><Activity size={18}/><select id="sensitivity" value={sensitivity} onChange={e=>setSensitivity(e.target.value as Sensitivity)}><option value="conservative">Conservative · 3+ net votes</option><option value="balanced">Balanced · 2+ net votes</option><option value="exploratory">Exploratory · 1+ net vote</option></select><ChevronDown size={18}/></div>
            <p className="sensitivity-note">One scan calculates all three modes. Change mode without another market API request.</p>
            <label htmlFor="zone">Time zone</label><div className="select-wrap"><Globe2 size={18}/><select id="zone" value={zone} onChange={e=>setZone(+e.target.value)}>{zones.map(z=><option value={z} key={z}>{zoneLabel(z)}{z===360?' · Bangladesh':z===480?' · Malaysia / Singapore':z===0?' · UTC':''}</option>)}</select><ChevronDown size={18}/></div>
            <div className="next"><div><span>Next candle opens in</span><strong>{count}</strong></div><div className="next-icon"><Clock3 size={22}/></div></div>
            <button className="generate" disabled={loading} onClick={scan}>{loading?<RefreshCw size={21} className="spin"/>:<Activity size={22}/>} {loading?'Analyzing real candles…':'Generate signal'}</button>
            <div className="cache-info"><span>{cacheHit?'✓ Same-candle cache reused · 0 new market credits':'Same-candle scan cache active'}</span><strong>{savedRequests} repeat requests avoided</strong></div>
            {!configured&&<p className="connect-hint"><KeyRound size={15}/> <button onClick={()=>setSettings(true)}>Connect a free API key</button> to begin.</p>}
            {error&&<div role="alert" className="error"><TriangleAlert size={18}/><span>{error}</span></div>}
          </div>
          <div className="panel source"><div className="source-icon"><ShieldCheck size={22}/></div><div><h4>Twelve Data market feed</h4><p>Provider catalog · real markets only · no OTC</p></div></div>
        </section>
        <section className="right">
          <div className="panel chart-card">
            <div className="chart-head"><div><div className="chart-ticker">{pair} <span>{tf}</span></div><div className="price">{current?price(current.latest.c,pair):'—'} <span>{current?'Last closed price':'Last closed price unavailable'}</span></div></div><div className="feed-status"><span className={'dot '+(current&&!expired?'green':'')}/>{current?cacheHit?'Cached verified data':'Data received':'Awaiting scan'}</div></div>
            <Candles data={current?.candles||[]} symbol={pair} zone={zone}/>
            <div className="chart-foot"><span>Completed candles only</span><span>{current?'Latest: '+timeLabel(current.latest.t,zone,true):'No sample or simulated prices'}</span></div>
          </div>
          <div className="panel result-card">
            <div className="panel-heading"><h3><Activity size={20}/> Signal analysis</h3><span className="small-tag">{current?expired?'EXPIRED':cacheHit?'CACHE HIT':'LATEST SCAN':'WAITING'}</span></div>
            {current&&profile?<><div className={'signal-result '+tone}><div className="signal-icon">{profile.bias==='UP'?<ArrowUpRight size={32}/>:profile.bias==='DOWN'?<ArrowDownRight size={32}/>:<ShieldCheck size={30}/>}</div><div><span>Market direction · {sensitivity}</span><strong>{expired?'EXPIRED':directionLabel(profile)}</strong><p>{expired?'Target candle already opened. Rescan for a new target.':profile.reason}</p>{!expired&&<div className={'quality '+(profile.historicalSupport?'supported':'caution')}>{profile.historicalSupport?'Historical threshold met · research only':'CAUTION · no validated trading edge'}</div>}</div><div className="score"><span>Historical hit rate</span><strong>{profile.history.rate===null?'—':(profile.history.rate*100).toFixed(1)+'%'}</strong><small>{profile.history.sample} observations · net score {current.score}</small></div></div>
              <div className="timing"><div><span>Target candle opens</span><strong>{timeLabel(current.entryAt,zone,true)}</strong></div><div><span>Target candle closes</span><strong>{timeLabel(current.expiresAt,zone,true)}</strong></div></div>
              <div className="note">Directional bias is a rule-based research opinion, not an instruction to trade. Low or insufficient historical evidence is flagged. Historical hit rate is not a calibrated forecast probability. The active unfinished candle is excluded.</div></>:<div className="empty-signal"><div className="signal-placeholder"><Activity size={31}/></div><div><strong>Ready to analyze</strong><p>Choose your pair and timeframe, then generate a scan. Direction and historical evidence will appear here.</p></div></div>}
          </div>
          <div className="panel indicators">
            <div className="panel-heading"><h3><BarChart3 size={20}/> Strategy indicators</h3><span className="small-tag">6 RULES</span></div>
            {(current?.indicators||['EMA 9 / 21 / 50','RSI (14)','MACD (12, 26, 9)','Bollinger Bands','Price action','Support / resistance'].map(name=>({name,value:'—',vote:0}))).map(i=><div className="indicator" key={i.name}><span>{i.name}</span><strong>{i.value}</strong><span className={'vote '+(i.vote>0?'up':i.vote<0?'down':'neutral')}>{current?i.vote>0?'Bullish':i.vote<0?'Bearish':'Neutral':'–'}</span></div>)}
            {current&&<div className="levels"><span>ATR: {price(current.atr,pair)}</span><span>Support: {price(current.support,pair)}</span><span>Resistance: {price(current.resistance,pair)}</span></div>}
          </div>
        </section>
      </div>
      <section className="panel history"><div className="panel-heading"><h3><Clock3 size={20}/> Scan history</h3><span className="small-tag">THIS SESSION</span></div>
        {history.length===0?<p className="history-empty">Your completed scans will appear here.</p>:<div className="history-list">{history.map((r,i)=>{const mode=r.scanMode||'balanced',p=r.profiles[mode];return <div className="history-row" key={r.now+i}><strong>{r.symbol}</strong><span>{r.interval} · {mode}</span><span>{timeLabel(r.now,zone,true)}</span><span className={'vote '+(p.bias==='UP'?'up':p.bias==='DOWN'?'down':'neutral')}>{p.bias==='NEUTRAL'?'NO TRADE':p.bias+' BIAS'}</span><span>{p.history.rate===null?'—':(p.history.rate*100).toFixed(1)+'% historical'}{!p.historicalSupport?' · Caution':''}</span></div>})}</div>}
      </section>
      <footer><span><LockKeyhole size={14}/> API key stays in this session</span><span>Independent research tool · Not affiliated with Quotex · Provider prices may differ from broker feed</span></footer>
    </main>
    {catalogOpen&&<div className="modal-backdrop" onClick={()=>{if(!catalogBusy)setCatalogOpen(false)}}><div className="modal catalog-modal panel" role="dialog" aria-modal="true" aria-label="Browse market assets" onClick={e=>e.stopPropagation()}><div className="panel-heading"><h3><BarChart3 size={21}/> Asset catalog</h3><button className="icon-button" disabled={catalogBusy} aria-label="Close asset catalog" onClick={()=>setCatalogOpen(false)}><X size={22}/></button></div><p>Load assets directly from Twelve Data. Listings may require a paid data plan or may not support intraday candles. No OTC listings.</p><label htmlFor="category">Asset category</label><div className="select-wrap"><select id="category" disabled={catalogBusy} value={catalog} onChange={e=>{setCatalog(e.target.value as Catalog);setCatalogRows([]);setCatalogLoaded(false);setCatalogPage(1);setCatalogError('')}}>{Object.entries(CATALOGS).map(([value,item])=><option key={value} value={value}>{item.label}</option>)}</select><ChevronDown size={18}/></div><label htmlFor="asset-query">{catalog==='search'?'Search by name or symbol':'Exact symbol filter (optional)'}</label><input id="asset-query" value={query} disabled={catalogBusy} onChange={e=>{setQuery(e.target.value);setCatalogLoaded(false);setCatalogRows([]);setCatalogPage(1)}} placeholder={catalog==='search'?'e.g. gold, AAPL, EUR/USD':'Leave empty for the full paged catalog'}/><button className="generate" disabled={catalogBusy} onClick={()=>loadCatalog(1)}>{catalogBusy?'Loading provider catalog…':'Load assets'}</button>{catalogError&&<div role="alert" className="error"><TriangleAlert size={18}/><span>{catalogError}</span></div>}{catalogLoaded&&<><div className="catalog-list">{catalogRows.length?catalogRows.map((a,i)=><button className="catalog-row" key={[a.symbol,a.exchange,a.mic,i].join('|')} onClick={()=>chooseAsset(a)}><div><strong>{a.symbol}</strong><small>{a.name}</small></div><div><span>{a.exchange||'Provider composite'}</span>{a.plan&&<small>{a.plan} plan</small>}</div></button>):<p>No matching listings.</p>}</div><div className="catalog-paging"><button disabled={catalogBusy||catalogPage<=1} onClick={()=>loadCatalog(catalogPage-1)}>Previous</button><span>Page {catalogPage} · {catalogRows.length} shown</span><button disabled={catalogBusy||!catalogNext} onClick={()=>loadCatalog(catalogPage+1)}>Next</button></div></>}</div></div>}
    {settings&&<div className="modal-backdrop" onClick={()=>setSettings(false)}><div className="modal panel" role="dialog" aria-modal="true" aria-label="API Settings" onClick={e=>e.stopPropagation()}><div className="panel-heading"><h3><KeyRound size={21}/> Market data connection</h3><button className="icon-button" aria-label="Close settings" onClick={()=>setSettings(false)}><X size={22}/></button></div><p>Get a free Twelve Data account and enter your API key to enable live market scans.</p><a className="get-key" href="https://twelvedata.com/" target="_blank" rel="noreferrer">Get free API key</a><label htmlFor="key">Twelve Data API key</label><input id="key" type="password" autoComplete="off" spellCheck={false} placeholder={serverKey?'Server key configured':'Paste your API key'} value={key} onChange={e=>changeKey(e.target.value.trim())}/><p className="note">The key is sent to this site's server to request data. It is not saved in browser storage or included in the site source. The API provider verifies it during your first scan. Catalog availability does not guarantee free intraday access; provider plan, market hours and licensing limits apply.</p><button className="generate" onClick={()=>{setSettings(false);setError('')}}>Done</button></div></div>}
  </div>;
}
