import {CATALOGS,Catalog,normalizeCatalog} from '../../../lib/catalog';
import {BOT_CONFIG} from '../../../lib/bot-config';
export const dynamic='force-dynamic';
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function POST(request:Request){
  if(BOT_CONFIG.mode==='demo')return json({error:'Random demo does not access live data.'},403);
  try{
    const b=await request.json() as {key?:unknown;category?:unknown;page?:unknown;query?:unknown};
    const key=(process.env.TWELVE_DATA_API_KEY||'').trim()||(typeof b.key==='string'?b.key.trim():'');
    if(!key||key.length>256||!/^[A-Za-z0-9_-]+$/.test(key))return json({error:'Connect your own Twelve Data API key first.'},401);
    if(typeof b.category!=='string'||!Object.hasOwn(CATALOGS,b.category))return json({error:'Choose a valid catalog.'},400);
    const category=b.category as Catalog;
    const page=Number(b.page||1);
    if(!Number.isSafeInteger(page)||page<1||page>100000)return json({error:'Invalid page.'},400);
    const query=typeof b.query==='string'?b.query.trim().slice(0,80):'';
    if(category==='search'&&!query)return json({error:'Enter a symbol or instrument name.'},400);
    const params=new URLSearchParams({apikey:key,outputsize:'50'});
    if(category==='search'){params.set('symbol',query);params.set('show_plan','true')}
    else {params.set('page',String(page));if(query)params.set('symbol',query);if(['stocks','etfs','funds','bonds'].includes(category))params.set('show_plan','true')}
    const resp=await fetch('https://api.twelvedata.com/'+CATALOGS[category].route+'?'+params,{cache:'no-store',signal:AbortSignal.timeout(18000)});
    const raw:any=await resp.json();
    if(!resp.ok||raw?.status==='error'){
      const code=Number(raw?.code||resp.status);
      return json({error:code===429?'API credit limit reached. Wait and try again.':code===401||code===403?'API key or plan access rejected.':'Provider catalog is unavailable. Try another category or search.'},[401,403,429].includes(code)?code:502)
    }
    const entries=raw?.data??raw?.result?.list??raw;
    const sourceRows=Array.isArray(entries)?entries:Array.isArray(entries?.list)?entries.list:null;
    if(!sourceRows)return json({error:'Unexpected provider catalog response.'},502);
    const assets=normalizeCatalog(raw,category);
    if(category!=='search')assets.sort((a,b)=>a.symbol.localeCompare(b.symbol)||String(a.exchange||'').localeCompare(String(b.exchange||'')));
    return json({assets,page,hasNext:category!=='search'&&sourceRows.length===50,count:typeof raw?.result?.count==='number'?raw.result.count:typeof raw?.count==='number'?raw.count:null});
  }catch{return json({error:'Could not load provider assets. No catalog was invented.'},503)}
}
