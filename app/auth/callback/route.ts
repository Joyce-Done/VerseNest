import {NextResponse} from 'next/server';
import {serverClient} from '../../../lib/supabase/server';
import {appUrl} from '../../../lib/platform/stripe';
export async function GET(request:Request){
 const code=new URL(request.url).searchParams.get('code');
 if(code){const db=await serverClient();const {error}=await db.auth.exchangeCodeForSession(code);if(!error)return NextResponse.redirect(appUrl()+'/');}
 return NextResponse.redirect(appUrl()+'/login?error=callback');
}
