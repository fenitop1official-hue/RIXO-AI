import {NextRequest,NextResponse} from 'next/server';
import {validCode} from '../../lib/access';
const page=(msg='')=>new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RIXO AI · Login</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#08111b;color:#edf4fb;font-family:system-ui"><form method="post" action="/login" style="width:min(320px,85vw)"><h1>RIXO AI</h1><p style="color:#ff7b88">${msg}</p><input name="code" type="password" placeholder="Access code" required autofocus style="box-sizing:border-box;width:100%;padding:12px;border-radius:10px;border:1px solid #26364a;background:#0c1520;color:#fff"><button style="margin-top:12px;width:100%;padding:12px;border:0;border-radius:10px;background:#36dba2;font-weight:700">Login</button></form>`,{status:msg?401:200,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
export function GET(){return page()}
export async function POST(req:NextRequest){
  const code=String((await req.formData()).get('code')||'').trim();
  if(!validCode(code))return page('Wrong access code.');
  const res=NextResponse.redirect(new URL('/',req.url),303);
  res.cookies.set('rixo_code',code,{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',maxAge:2592000,path:'/'});
  return res;
}
