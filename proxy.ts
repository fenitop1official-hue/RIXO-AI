import {NextRequest,NextResponse} from 'next/server';
import {validCode} from './lib/access';
export function proxy(req:NextRequest){
  if(validCode(req.cookies.get('rixo_code')?.value||''))return NextResponse.next();
  if(req.nextUrl.pathname.startsWith('/api/'))return NextResponse.json({error:'Login required.'},{status:401});
  return NextResponse.redirect(new URL('/login',req.url));
}
export const config={matcher:['/((?!login|_next/|favicon.svg).*)']};
